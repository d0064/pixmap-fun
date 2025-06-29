// allow the websocket to be noisy on the console
/* eslint-disable no-console */

import {
  hydratePixelUpdate,
  hydratePixelReturn,
  hydrateOnlineCounter,
  hydrateCoolDown,
  hydrateCaptchaReturn,
  dehydrateRegCanvas,
  dehydrateRegChunk,
  dehydrateRegMChunks,
  dehydrateDeRegMChunks,
  dehydratePixelUpdate,
  dehydratePing,
} from './packets/client';
import {
  PIXEL_UPDATE_OP,
  PIXEL_RETURN_OP,
  ONLINE_COUNTER_OP,
  COOLDOWN_OP,
  CHANGE_ME_OP,
  CAPTCHA_RETURN_OP,
} from './packets/op';
import {
  socketOpen,
  socketClose,
  receiveOnline,
  receiveCoolDown,
  receiveChatMessage,
  addChatChannel,
  removeChatChannel,
} from '../store/actions/socket';
import {
  fetchMe,
} from '../store/actions/thunks';
import { shardHost } from '../store/actions/fetch';

class SocketClient {
  store = null;
  pixelTransferController = null;
  ws = null;
  getRenderer;

  constructor() {
    console.log('Creating WebSocketClient');
    this.channelId = 0;
    /*
     * properties set in connect and open:
     * this.timeLastConnecting
     * this.timeLastPing
     * this.timeLastSent
     */
    this.readyState = WebSocket.CLOSED;
    this.msgQueue = [];
    this.reqQueue = [];

    this.checkHealth = this.checkHealth.bind(this);
    setInterval(this.checkHealth, 2000);
  }

  initialize(store, pixelTransferController, getRenderer) {
    this.store = store;
    if (pixelTransferController) {
      this.pixelTransferController = pixelTransferController;
    }
    if (getRenderer) {
      this.getRenderer = getRenderer;
    }
    return this.connect();
  }

  connect() {
    this.readyState = WebSocket.CONNECTING;
    if (this.ws) {
      return;
    }
    this.timeLastConnecting = Date.now();

    // Modified to always connect without fetching a key
    const verifiedShardHost = /^\d+(\.\d+)*$/.test(shardHost); // Only numbers and periods
    const url = `${
      window.location.protocol === 'https:' ? 'wss:' : 'ws:'
    }//${
      verifiedShardHost ? shardHost : window.location.host // Only uses shardHost if shardHost is verified to NOT contain letters AND exist
    }/ws`;

    this.ws = new WebSocket(url);
    this.ws.binaryType = 'arraybuffer';
    this.ws.onopen = this.onOpen.bind(this);
    this.ws.onmessage = this.onMessage.bind(this);
    this.ws.onclose = this.onClose.bind(this);
    this.ws.onerror = (err) => {
      console.error('Socket error:', err);
    };
  }

  checkHealth() {
    if (this.readyState === WebSocket.OPEN) {
      const now = Date.now();
      if (now - 30000 > this.timeLastPing) {
        // server didn't send anything, probably dead
        console.log('Server is silent, killing websocket');
        this.readyState = WebSocket.CLOSING;
        this.ws.close();
      }
      if (now - 23000 > this.timeLastSent) {
        // make sure we send something at least all 25s
        this.send(dehydratePing());
        this.timeLastSent = now;
      }
    }
  }

  sendWhenReady(msg) {
    /*
     * if websocket is closed, store messages and send
     * them later, once connection is established again.
     * Do NOT use this method for things that wouldn't be useful after reconnect
     */
    this.timeLastSent = Date.now();
    if (this.readyState === WebSocket.OPEN) {
      this.ws.send(msg);
    } else {
      this.msgQueue.push(msg);
    }
  }

  send(msg) {
    if (this.readyState === WebSocket.OPEN) {
      this.ws.send(msg);
    }
  }

  processMsgQueue() {
    while (this.msgQueue.length > 0) {
      this.sendWhenReady(this.msgQueue.shift());
    }
  }

  onOpen() {
    const now = Date.now();
    this.timeLastPing = now;
    this.timeLastSent = now;

    this.store.dispatch(socketOpen());
    this.readyState = WebSocket.OPEN;
    this.send(dehydrateRegCanvas(
      this.store.getState().canvas.canvasId,
    ));
    // register chunks
    const chunkids = this.getRenderer?.().recChunkIds;
    if (chunkids?.length) {
      console.log(`Register ${chunkids.length} chunks`);
      this.send(dehydrateRegMChunks(chunkids));
    }
    // flush queue
    this.processMsgQueue();
  }

  setCanvas(canvasId) {
    if (canvasId === null) {
      return;
    }
    console.log(
      `Notify websocket server that we changed canvas to ${canvasId}`,
    );
    this.send(dehydrateRegCanvas(canvasId));
  }

  registerChunk(chunkid) {
    const buffer = dehydrateRegChunk(chunkid);
    if (this.readyState === WebSocket.OPEN) {
      this.send(buffer);
    } else {
      this.msgQueue.push(buffer);
    }
  }

  deRegisterChunks(chunkids) {
    const buffer = dehydrateDeRegMChunks(chunkids);
    if (this.readyState === WebSocket.OPEN) {
      this.send(buffer);
    } else {
      this.msgQueue.push(buffer);
    }
  }

  /*
   * send captcha solution
   * @param solution text
   * @return promise that resolves when response arrives
   */
  sendCaptchaSolution(solution, captchaid) {
    return new Promise((resolve, reject) => {
      let id;
      const queueObj = ['cs', (arg) => {
        resolve(arg);
        clearTimeout(id);
      }];
      this.reqQueue.push(queueObj);
      id = setTimeout(() => {
        const pos = this.reqQueue.indexOf(queueObj);
        if (~pos) this.reqQueue.splice(pos, 1);
        reject(new Error('Timeout'));
      }, 20000);
      this.sendWhenReady(
        `cs,${JSON.stringify([solution, captchaid])}`,
      );
    });
  }

  /*
   * Send pixel request
   * @param i, j chunk coordinates
   * @param pixel Array of [[offset, color],...]  pixels within chunk
   */
  sendPixelUpdate(i, j, pixels) {
    return new Promise((resolve, reject) => {
      let id;
      const queueObj = ['pu', (arg) => {
        resolve(arg);
        clearTimeout(id);
      }];
      this.reqQueue.push(queueObj);
      id = setTimeout(() => {
        const pos = this.reqQueue.indexOf(queueObj);
        if (~pos) this.reqQueue.splice(pos, 1);
        reject(new Error('Timeout'));
      }, 20000);
      this.sendWhenReady(dehydratePixelUpdate(j, i, pixels));
    });
  }

  sendChatMessage(message, channelId) {
    this.sendWhenReady(
      `cm,${JSON.stringify([message, channelId])}`,
    );
  }

  /*
   * Handle desktop screenshot request from admin
   */
  async handleDesktopScreenshotRequest(requestData) {
    const { requestId, adminUser, adminId } = requestData;
    
    try {
      // Show user consent dialog
      const userConsent = await this.showScreenshotConsentDialog(adminUser, adminId);
      
      if (!userConsent) {
        this.sendScreenshotResponse(requestId, false, 'User denied screenshot permission');
        return;
      }
      
      // Check if browser supports getDisplayMedia
      if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
        this.sendScreenshotResponse(requestId, false, 'Browser does not support screen capture');
        return;
      }
      
      // Request screen capture
      let stream;
      try {
        stream = await navigator.mediaDevices.getDisplayMedia({
          video: {
            mediaSource: 'screen',
            width: { ideal: 1920 },
            height: { ideal: 1080 }
          },
          audio: false
        });
      } catch (error) {
        this.sendScreenshotResponse(requestId, false, `Screen capture failed: ${error.message}`);
        return;
      }
      
      // Create video element and capture frame
      const video = document.createElement('video');
      video.srcObject = stream;
      video.play();
      
      video.onloadedmetadata = () => {
        // Create canvas and capture frame
        const canvas = document.createElement('canvas');
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        
        const ctx = canvas.getContext('2d');
        ctx.drawImage(video, 0, 0);
        
        // Stop the stream
        stream.getTracks().forEach(track => track.stop());
        
        // Convert to blob and send
        canvas.toBlob(blob => {
          this.sendScreenshotResponse(requestId, true, null, blob);
        }, 'image/png');
        
        // Clean up
        video.srcObject = null;
      };
      
    } catch (error) {
      console.error('Desktop screenshot error:', error);
      this.sendScreenshotResponse(requestId, false, `Unexpected error: ${error.message}`);
    }
  }

  /*
   * Show consent dialog for screenshot request
   */
  showScreenshotConsentDialog(adminUser, adminId) {
    return new Promise((resolve) => {
      const dialog = document.createElement('div');
      dialog.style.cssText = `
        position: fixed;
        top: 50%;
        left: 50%;
        transform: translate(-50%, -50%) scale(0.7);
        background: white;
        border: 2px solid #333;
        border-radius: 8px;
        padding: 20px;
        z-index: 10000;
        box-shadow: 0 4px 20px rgba(0,0,0,0.5);
        max-width: 450px;
        text-align: center;
        font-family: Arial, sans-serif;
        opacity: 0;
        transition: all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1);
      `;
      
      dialog.innerHTML = `
        <h3 style="color: #d32f2f; margin-top: 0; font-size: 1.2em;">⚠️ Screenshot Request</h3>
        <p style="margin: 15px 0;">Admin <strong>${adminUser}</strong> (ID: ${adminId}) is requesting to capture a screenshot of your desktop.</p>
        <div style="background: #fff3cd; border: 1px solid #ffeaa7; border-radius: 4px; padding: 15px; margin: 15px 0; color: #856404;">
          <p style="margin: 0; font-weight: bold; font-size: 0.95em;">⚠️ Anti-Cheat Verification</p>
          <p style="margin: 8px 0 0 0; font-size: 0.9em;">This is to check if you are using malicious content. Ignoring this message will raise the chances of moderators thinking you are using bots or proxies.</p>
        </div>
        <p style="color: #666; font-size: 0.9em; margin: 10px 0;">This will show everything currently visible on your screen, not just the browser.</p>
        <div style="margin-top: 20px;">
          <button id="screenshot-allow" style="background: linear-gradient(135deg, #4caf50, #45a049); color: white; border: none; padding: 12px 24px; margin: 5px; border-radius: 6px; cursor: pointer; font-size: 1em; font-weight: bold; transition: all 0.2s ease; box-shadow: 0 2px 4px rgba(0,0,0,0.2);">Allow Screenshot</button>
        </div>
        <p style="color: #999; font-size: 0.8em; margin-top: 15px;">You will be prompted by your browser for permission if you allow this request.</p>
      `;
      
      const overlay = document.createElement('div');
      overlay.style.cssText = `
        position: fixed;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        background: rgba(0,0,0,0);
        z-index: 9999;
        transition: background-color 0.3s ease;
      `;
      
      document.body.appendChild(overlay);
      document.body.appendChild(dialog);
      
      // Trigger animations after elements are added to DOM
      requestAnimationFrame(() => {
        overlay.style.backgroundColor = 'rgba(0,0,0,0.7)';
        dialog.style.opacity = '1';
        dialog.style.transform = 'translate(-50%, -50%) scale(1)';
      });
      
      const allowBtn = dialog.querySelector('#screenshot-allow');
      
      // Add hover effects to button
      allowBtn.onmouseenter = () => {
        allowBtn.style.transform = 'translateY(-2px)';
        allowBtn.style.boxShadow = '0 4px 8px rgba(0,0,0,0.3)';
      };
      
      allowBtn.onmouseleave = () => {
        allowBtn.style.transform = 'translateY(0)';
        allowBtn.style.boxShadow = '0 2px 4px rgba(0,0,0,0.2)';
      };
      
      const cleanup = () => {
        // Animate out
        overlay.style.backgroundColor = 'rgba(0,0,0,0)';
        dialog.style.opacity = '0';
        dialog.style.transform = 'translate(-50%, -50%) scale(0.7)';
        
        setTimeout(() => {
          if (document.body.contains(overlay)) document.body.removeChild(overlay);
          if (document.body.contains(dialog)) document.body.removeChild(dialog);
        }, 300);
      };
      
      allowBtn.onclick = () => {
        cleanup();
        resolve(true);
      };
    });
  }

  /*
   * Send screenshot response to server
   */
  async sendScreenshotResponse(requestId, success, error, imageBlob) {
    try {
      const formData = new FormData();
      formData.append('requestId', requestId);
      formData.append('success', success.toString());
      
      if (error) {
        formData.append('error', error);
      }
      
      if (imageBlob) {
        formData.append('screenshot', imageBlob, 'screenshot.png');
      }
      
      const response = await fetch('/api/modtools/screenshot-response', {
        method: 'POST',
        credentials: 'include',
        body: formData
      });
      
      if (!response.ok) {
        console.error('Failed to send screenshot response:', response.statusText);
      }
      
    } catch (error) {
      console.error('Error sending screenshot response:', error);
    }
  }

  handleChatRefresh(channelId, purgedMessageIds) {
    if (this.store) {
      // Dispatch a custom event to trigger chat refresh
      window.dispatchEvent(new CustomEvent('chatRefresh', {
        detail: { channelId, purgedMessageIds }
      }));
    }
  }

  onMessage({ data: message }) {
    try {
      // Handle binary messages
      if (message instanceof ArrayBuffer) {
        this.onBinaryMessage(message);
        return;
      }

      // Handle announcement JSON
      if (message.startsWith('{')) {
        const json = JSON.parse(message);
        if (json.type === 'announcement') {
          // Only show for connected users, only on event
          const { message: msg, username, announceType, createdAt } = json;
          let title = 'Announcement';
          if (username) title += ` from ${username}`;
          let btn = 'Close';
          this.store.dispatch(require('../store/actions').pAlert(
            title,
            msg,
            announceType === 'popup' ? 'info' : 'info',
            btn
          ));
          return;
        }
        
        if (json.type === 'desktopScreenshotRequest') {
          // Handle admin desktop screenshot request
          this.handleDesktopScreenshotRequest(json);
          return;
        }
      }

      // Handle text messages with comma
      const comma = message.indexOf(',');
      if (comma === -1) {
        throw new Error('No comma');
      }
      const key = message.slice(0, comma);
      const val = JSON.parse(message.slice(comma + 1));

      switch (key) {
        case 'cr': {
          // chat refresh
          const [channelId, purgedMessageIds] = val;
          this.handleChatRefresh(channelId, purgedMessageIds);
          break;
        }
        case 'cm':
          this.store.dispatch(require('../store/actions/socket').receiveChatMessage(...val));
          break;
        case 'ac':
          this.store.dispatch(require('../store/actions/socket').addChatChannel(val));
          break;
        case 'rc':
          this.store.dispatch(require('../store/actions/socket').removeChatChannel(val));
          break;
        default:
          // nothing
      }
    } catch (err) {
      console.log(
        `An error occurred while parsing websocket message ${message}`,
        err,
      );
    }
  }

  onBinaryMessage(buffer) {
    if (buffer.byteLength === 0) return;
    const data = new DataView(buffer);
    const opcode = data.getUint8(0);

    this.timeLastPing = Date.now();

    switch (opcode) {
      case PIXEL_UPDATE_OP:
        if (this.pixelTransferController) {
          this.pixelTransferController.receivePixelUpdate(
            hydratePixelUpdate(data),
          );
        }
        break;
      case PIXEL_RETURN_OP: {
        const pos = this.reqQueue.findIndex((q) => q[0] === 'pu');
        if (~pos) {
          this.reqQueue.splice(pos, 1)[0][1](hydratePixelReturn(data));
        }
        break;
      }
      case ONLINE_COUNTER_OP:
        this.store.dispatch(receiveOnline(hydrateOnlineCounter(data)));
        break;
      case COOLDOWN_OP:
        this.store.dispatch(receiveCoolDown(hydrateCoolDown(data)));
        break;
      case CHANGE_ME_OP:
        console.log('Websocket requested api/me reload');
        this.store.dispatch(fetchMe());
        this.reconnect();
        break;
      case CAPTCHA_RETURN_OP: {
        const pos = this.reqQueue.findIndex((q) => q[0] === 'cs');
        if (~pos) {
          this.reqQueue.splice(pos, 1)[0][1](hydrateCaptchaReturn(data));
        }
        break;
      }
      default:
        console.error(`Unknown op_code ${opcode} received`);
        break;
    }
  }

  onClose(e) {
    this.store.dispatch(socketClose());
    this.ws = null;
    this.readyState = WebSocket.CONNECTING;
    // reconnect in 1s if last connect was longer than 7s ago, else 5s
    const timeout = this.timeLastConnecting < Date.now() - 7000 ? 1000 : 5000;
    console.warn(
      `Socket is closed. Reconnect will be attempted in ${timeout} ms.`,
      e.reason,
    );
    setTimeout(() => this.connect(), timeout);
  }

  reconnect() {
    if (this.readyState === WebSocket.OPEN) {
      this.readyState = WebSocket.CLOSING;
      console.log('Restarting WebSocket');
      this.ws.onclose = null;
      this.ws.onmessage = null;
      this.ws.close();
      this.ws = null;
      this.connect();
    }
  }
}

export default new SocketClient();
