/*
 * class for chat communications
 */
import { Op } from 'sequelize';
import { query } from '../data/sql/database';
import fetch from 'node-fetch';
import logger from './logger';
import client from './client';
import RateLimiter from '../utils/RateLimiter';
import { getNamesToIds } from '../data/sql/RegUser';
import {
    getIdsToIps,
    getInfoToIps,
    getIPofIID,
} from '../data/sql/IPInfo';
import {
  Channel, RegUser, UserChannel, Message,
} from '../data/sql';
import { findIdByNameOrId } from '../data/sql/RegUser';
import ChatMessageBuffer from './ChatMessageBuffer';
import socketEvents from '../socket/socketEvents';
import isIPAllowed from './isAllowed';
import {
  mutec, unmutec,
  unmutecAll, listMutec,
  mute,
  unmute,
  allowedChat,
  getPixelCount,
} from '../data/redis/chat';
import { banIP } from '../data/sql/Ban';
import Ban from '/root/pixelplanet/src/data/sql/Ban.js';
import { DailyCron } from '../utils/cron';
import { escapeMd } from './utils';
import ttags from './ttag';
import { nextEvent, getEventArea, CANVAS_ID } from '../data/redis/Event';

import { USE_MAILER } from './config';
import {
  CHAT_CHANNELS,
  EVENT_USER_NAME,
  INFO_USER_NAME,
  APISOCKET_USER_NAME,
  TILE_SIZE,
} from './constants';
import axios from 'axios';
import fs from 'fs';
import { exec } from 'child_process';
import path from 'path';
import cron from 'node-cron';
import moment from 'moment';
import canvases from './canvases';

function getUserFromMd(mdUserLink) {
  let mdUser = mdUserLink.trim();
  if (mdUser[0] === '@') {
    mdUser = mdUser.substring(1);
    if (mdUser[0] === '[' && mdUser[mdUser.length - 1] === ')') {
      // if mdUser ping, select Id
      mdUser = mdUser.substring(
        mdUser.lastIndexOf('(') + 1, mdUser.length - 1,
      ).trim();
    }
  }
  return mdUser;
}

export class ChatProvider {
  constructor() {
    this.defaultChannels = {};
    this.langChannels = {};
    this.publicChannelIds = [];
    this.enChannelId = 0;
    this.infoUserId = 1;
    this.eventUserId = 1;
    this.autobanPhrase = null;
    this.apiSocketUserId = 1;
    this.caseCheck = /^[A-Z !.]*$/;
    this.cyrillic = /[\u0436-\u043B]'/;
    this.substitutes = [
      {
        regexp: /http[s]?:\/\/(old.)?pixelplanet\.fun\/#/g,
        replace: '#',
      },
    ];
    this.chatMessageBuffer = new ChatMessageBuffer(socketEvents);
    this.clearOldMessages = this.clearOldMessages.bind(this);
    this.channelCooldowns = {}; // Track cooldowns per channel

    socketEvents.on('recvChatMessage', async (user, message, channelId) => {
      const errorMsg = await this.sendMessage(user, message, channelId);
      if (errorMsg) {
        socketEvents.broadcastSUChatMessage(
          user.id,
          'info',
          errorMsg,
          channelId,
          this.infoUserId,
          'il',
        );
      }
    });

    // Schedule the task for every odd day at 8 PM UTCz
    cron.schedule('0 20 */2 * *', () => {
      const today = new Date();
      if (today.getDate() % 2 !== 0) { // Check if the day is odd
        this.executeScheduledCommands();
      }
    });

    // Initialize void event tracking
    this.voidEvent = {
      phase: 'waiting',
      nextStart: null,
      location: null,
      duration: 8 * 60 * 1000 // 8 minutes in milliseconds
    };

    // Update void event status every minute
    setInterval(async () => {
      try {
        const nextEventTime = await nextEvent();
        if (!nextEventTime) {
          // No event scheduled
          this.voidEvent.phase = 'waiting';
          this.voidEvent.nextStart = null;
          this.voidEvent.location = null;
          return;
        }

        const now = Date.now();
        // Redis stores timestamp in milliseconds
        const nextEventMs = Number(nextEventTime);
        const timeUntilEvent = nextEventMs - now;

        if (timeUntilEvent > 30 * 60 * 1000) { // More than 30 minutes
          this.voidEvent.phase = 'waiting';
          this.voidEvent.nextStart = nextEventMs;
          this.voidEvent.location = null;
        } else if (timeUntilEvent > 0) { // Less than 30 minutes but not started
          this.voidEvent.phase = 'starting';
          this.voidEvent.nextStart = nextEventMs;
          // Get void location
          const eventArea = await getEventArea();
          if (eventArea) {
            const [i, j] = eventArea;
            const { size: canvasSize } = canvases[CANVAS_ID];
            const x = i * TILE_SIZE - canvasSize / 2;
            const y = j * TILE_SIZE - canvasSize / 2;
            this.voidEvent.location = { x, y };
          }
        } else if (timeUntilEvent > -this.voidEvent.duration) { // Event is active
          this.voidEvent.phase = 'active';
          this.voidEvent.nextStart = nextEventMs;
          // Get current void location
          const eventArea = await getEventArea();
          if (eventArea) {
            const [i, j] = eventArea;
            const { size: canvasSize } = canvases[CANVAS_ID];
            const x = i * TILE_SIZE - canvasSize / 2;
            const y = j * TILE_SIZE - canvasSize / 2;
            this.voidEvent.location = { x, y };
          }
        } else { // Event has ended
          this.voidEvent.phase = 'ended';
          this.voidEvent.nextStart = nextEventMs;
          this.voidEvent.location = null;
        }
      } catch (error) {
        logger.error(`Error updating void event status: ${error.message}`);
      }
    }, 60000); // Update every minute

    // Add void command regex (case insensitive)
    this.voidTimeRegex = /^when\s+void$/i;
    this.voidLocationRegex = /^where\s+void$/i;
  }

  async clearOldMessages() {
    if (!socketEvents.amIImportant()) {
      return;
    }
    const ids = Object.keys(this.defaultChannels);
    for (let i = 0; i < ids.length; i += 1) {
      const cid = ids[i];
      Message.destroy({
        where: {
          cid,
          createdAt: {
            [Op.lt]: new Date(new Date() - 10 * 24 * 3600 * 1000),
          },
        },
      });
    }
  }

  async initialize() {
    // find or create default channels
    for (let i = 0; i < CHAT_CHANNELS.length; i += 1) {
      const { name } = CHAT_CHANNELS[i];
      // eslint-disable-next-line no-await-in-loop
      const channel = await Channel.findOrCreate({
        where: { name },
        defaults: {
          name,
        },
      });
      const { id, type, lastTs } = channel[0];
      if (name === 'en') {
        this.enChannelId = id;
      }
      this.defaultChannels[id] = [
        name,
        type,
        lastTs,
      ];
      this.publicChannelIds.push(id);
    }
    // find or create non-english lang channels
    const langs = Object.keys(ttags);
    for (let i = 0; i < langs.length; i += 1) {
      const name = langs[i];
      if (name === 'default') {
        continue;
      }
      // eslint-disable-next-line no-await-in-loop
      const channel = await Channel.findOrCreate({
        where: { name },
        defaults: {
          name,
        },
      });
      const { id, type, lastTs } = channel[0];
      this.langChannels[name] = {
        id,
        type,
        lastTs,
      };
      this.publicChannelIds.push(id);
    }
    // find or create default users
    let name = INFO_USER_NAME;
    const infoUser = await RegUser.findOrCreate({
      attributes: [
        'id',
      ],
      where: { name },
      defaults: {
        name,
        verified: 3,
        email: 'info@example.com',
      },
      raw: true,
    });
    this.infoUserId = infoUser[0].id;
    name = EVENT_USER_NAME;
    const eventUser = await RegUser.findOrCreate({
      attributes: [
        'id',
      ],
      where: { name },
      defaults: {
        name,
        verified: 3,
        email: 'event@example.com',
      },
      raw: true,
    });
    this.eventUserId = eventUser[0].id;
    name = APISOCKET_USER_NAME;
    const apiSocketUser = await RegUser.findOrCreate({
      attributes: [
        'id',
      ],
      where: { name },
      defaults: {
        name,
        verified: 3,
        email: 'event@example.com',
      },
      raw: true,
    });
    this.apiSocketUserId = apiSocketUser[0].id;
    this.clearOldMessages();
    DailyCron.hook(this.clearOldMessages);
  }

  getDefaultChannels(lang) {
    const langChannel = {};
    if (lang && lang !== 'en') {
      const { langChannels } = this;
      if (langChannels[lang]) {
        const {
          id, type, lastTs,
        } = langChannels[lang];
        langChannel[id] = [lang, type, lastTs];
      }
    }
    return {
      ...langChannel,
      ...this.defaultChannels,
    };
  }

  static async addUserToChannel(
    userId,
    channelId,
    channelArray,
  ) {
    const [, created] = await UserChannel.findOrCreate({
      where: {
        UserId: userId,
        ChannelId: channelId,
      },
      raw: true,
    });

    if (created) {
      socketEvents.broadcastAddChatChannel(
        userId,
        channelId,
        channelArray,
      );
    }
  }

  /*
   * user.lang has to be set
   * this is just the case in chathistory.js and SocketServer
   */
  userHasChannelAccess(user, cid) {
    if (this.defaultChannels[cid]) {
      return true;
    }
    if (user.channels[cid]) {
      return true;
    }
    const { lang } = user;
    return !!(this.langChannels[lang]
      && this.langChannels[lang].id === cid);
  }

  checkIfDm(user, cid) {
    if (this.defaultChannels[cid]) {
      return null;
    }
    const channelArray = user.channels[cid];
    if (channelArray && channelArray.length === 4) {
      return user.channels[cid][3];
    }
    return null;
  }

  getHistory(cid, limit = 30) {
    return this.chatMessageBuffer.getMessages(cid, limit);
  }

  async executeScheduledCommands() {
    // Execute the first command
    await this.adminCommands('/oddity bcd 7200', 'channelId', { name: 'Scheduler' });
    
    // Wait for 3 seconds
    await new Promise(resolve => setTimeout(resolve, 3000));

    // Execute the second command
    await this.adminCommands('/oddity pcd 7200', 'channelId', { name: 'Scheduler' });

    // Wait for 2 hours (7200 seconds)
    setTimeout(() => {
      this.disbandCooldowns();
    }, 7200000); // 2 hours in milliseconds
  }

  async disbandCooldowns() {
    // Restore original values for bcd and pcd
    const filePath = path.join(__dirname, '../dist/canvases.json');
    let canvasData;
    try {
      const data = fs.readFileSync(filePath, 'utf8');
      canvasData = JSON.parse(data);
    } catch (error) {
      console.error('Error reading canvases.json:', error);
      return;
    }

    const cooldowns = canvasData['0'];
    cooldowns.bcd = 1000; // Restore original value
    cooldowns.pcd = 2000; // Restore original value

    // Write the restored values back to the JSON file
    try {
      fs.writeFileSync(filePath, JSON.stringify(canvasData, null, 2));
    } catch (error) {
      console.error('Error writing to canvases.json:', error);
    }

    // Announce the disbanding
    this.broadcastChatMessage(
      'info',
      'Cooldowns for bcd and pcd have been restored to their original values.',
      'channelId',
      this.infoUserId
    );
  }

  formatDuration(seconds) {
    if (seconds < 60) {
      return `${seconds} second${seconds !== 1 ? 's' : ''}`;
    } else if (seconds < 3600) {
      const minutes = Math.floor(seconds / 60);
      return `${minutes} minute${minutes !== 1 ? 's' : ''}`;
    } else if (seconds < 86400) {
      const hours = Math.floor(seconds / 3600);
      return `${hours} hour${hours !== 1 ? 's' : ''}`;
    } else if (seconds < 2592000) {
      const days = Math.floor(seconds / 86400);
      return `${days} day${days !== 1 ? 's' : ''}`;
    } else if (seconds < 31536000) {
      const months = Math.floor(seconds / 2592000);
      return `${months} month${months !== 1 ? 's' : ''}`;
    } else {
      const years = Math.floor(seconds / 31536000);
      return `${years} year${years !== 1 ? 's' : ''}`;
    }
  }

  async adminCommands(message, channelId, user) {
    // admin commands
    const cmdArr = message.split(' ');
    const cmd = cmdArr[0].substring(1); // get the command without the leading '/'
    const args = cmdArr.slice(1); // get the arguments
    const initiator = `@[${escapeMd(user.name)}](${user.id})`;
    
    switch (cmd) {
      case 'mute': {
        const timeMin = Number(args.slice(-1));
        if (args.length < 2 || Number.isNaN(timeMin)) {
          return this.mute(
            getUserFromMd(args.join(' ')),
            {
              printChannel: channelId,
              initiator,
            },
          );
        }
        return this.mute(
          getUserFromMd(args.slice(0, -1).join(' ')),
          {
            printChannel: channelId,
            initiator,
            duration: timeMin,
          },
        );
      }

      case 'unmute':
        return this.unmute(
          getUserFromMd(args.join(' ')),
          {
            printChannel: channelId,
            initiator,
          },
        );

      case 'mutec': {
        if (args[0]) {
          const cc = args[0].toLowerCase();
          const ret = await mutec(channelId, cc);
          if (ret === null) {
            return 'No legit country defined';
          }
          if (!ret) {
            return `Country ${cc} is already muted`;
          }
          if (ret) {
            this.broadcastChatMessage(
              'info',
              `Country ${cc} has been muted from this channel by ${initiator}`,
              channelId,
              this.infoUserId,
            );
          }
          return null;
        }
        return 'No country defined for mutec';
      }

      case 'unmutec': {
        if (args[0]) {
          const cc = args[0].toLowerCase();
          const ret = await unmutec(channelId, cc);
          if (ret === null) {
            return 'No legit country defined';
          }
          if (!ret) {
            return `Country ${cc} is not muted`;
          }
          this.broadcastChatMessage(
            'info',
            `Country ${cc} has been unmuted from this channel by ${initiator}`,
            channelId,
            this.infoUserId,
          );
          return null;
        }
        const ret = await unmutecAll(channelId);
        if (ret) {
          this.broadcastChatMessage(
            'info',
            `All countries unmuted from this channel by ${initiator}`,
            channelId,
            this.infoUserId,
          );
          return null;
        }
        return 'No country is currently muted from this channel';
      }

      case 'listmc': {
        const ccArr = await listMutec(channelId);
        if (ccArr.length) {
          return `Muted countries: ${ccArr}`;
        }
        return 'No country is currently muted from this channel';
      }

      case 'purge': {
        if (args.length < 2) {
          return 'Usage: /purge <userid> <amount|all>';
        }

        const targetUser = args[0];
        const amount = args[1];

        // Purge specific user's messages
        const userId = parseInt(targetUser, 10);
        if (isNaN(userId)) {
          return 'Invalid user ID';
        }

        // Get the user's name for the confirmation message
        const userResult = await query('SELECT name FROM Users WHERE id = ?', [userId]);
        if (!userResult || userResult.length === 0) {
          return 'User not found';
        }
        const userName = userResult[0].name;

        let messageCount;
        let isPurgeAll = false;

        if (amount.toLowerCase() === 'all') {
          isPurgeAll = true;
          // Get all messages from this user in the channel
          const messagesToPurge = await Message.findAll({
            where: {
              cid: channelId,
              uid: userId
            },
            order: [['createdAt', 'DESC']]
          });
          messageCount = messagesToPurge.length;
        } else {
          messageCount = parseInt(amount, 10);
          if (isNaN(messageCount) || messageCount <= 0) {
            return 'Invalid message count';
          }
        }

        // Get the messages to be purged
        const messagesToPurge = await Message.findAll({
          where: {
            cid: channelId,
            uid: userId
          },
          order: [['createdAt', 'DESC']],
          limit: isPurgeAll ? undefined : messageCount
        });

        // Delete the messages
        await Message.destroy({
          where: {
            cid: channelId,
            uid: userId
          },
          order: [['createdAt', 'DESC']],
          limit: isPurgeAll ? undefined : messageCount
        });

        // Clear the messages from the chat buffer
        const messages = this.chatMessageBuffer.buffer.get(channelId);
        if (messages) {
          if (isPurgeAll) {
            // Remove all messages from this user
            for (let i = messages.length - 1; i >= 0; i--) {
              if (messages[i][3] === userId) { // messages[i][3] is the uid
                messages.splice(i, 1);
              }
            }
          } else {
            // Filter out the most recent messages from this user
            let count = 0;
            for (let i = messages.length - 1; i >= 0 && count < messageCount; i--) {
              if (messages[i][3] === userId) { // messages[i][3] is the uid
                messages.splice(i, 1);
                count++;
              }
            }
          }
        }

        // Broadcast a system message to refresh the chat
        this.broadcastChatMessage(
          'info',
          `${messageCount} messages from ${userName} have been purged by ${initiator}`,
          channelId,
          this.infoUserId
        );

        // Force refresh the chat for all users with the purged message IDs
        const purgedMessageIds = messagesToPurge.map(msg => msg.id);
        socketEvents.broadcastChatRefresh(channelId, purgedMessageIds);

        return null;
      }

      case 'autoban': {
        if (args[0]) {
          this.autobanPhrase = args.join(' ');
          if (this.autobanPhrase === 'unset' || this.autobanPhrase.length < 5) {
            this.autobanPhrase = null;
          }
          return `Set autoban phrase on shard to ${this.autobanPhrase}`;
        }
        // eslint-disable-next-line
        if (this.autobanPhrase) {
          // eslint-disable-next-line
          return `Current autoban phrase on shard is ${this.autobanPhrase}, use "/autoban unset" to remove it`;
        }
        return 'Autoban phrase is currently not set on this shard';
      }

      case 'ban': {
        if (args.length < 3) {
          return 'Usage: /ban "<reason>" <duration> <username_or_id>'; 
        }
  
        const reason = args.slice(0, -2).join(' ') || 'no reason provided'; 
        const durationArg = args[args.length - 2]; 
        const targetUser = args[args.length - 1]; 

        const duration = this.parseDuration(durationArg);
        if (duration === null) {
          return 'Invalid duration format. Use formats like 1d, 7d, 1w, etc.';
        }
  
        // check if targetUser is a valid id or username
        let searchResult;
        if (!isNaN(targetUser)) {
          searchResult = await query('SELECT * FROM Users WHERE id = ?', [targetUser]);
        } else {
          // use case-insensitive comparison for username
          searchResult = await query('SELECT * FROM Users WHERE name = ?', [targetUser]);
        }
  
        if (!searchResult || searchResult.length === 0) {
          return `User "${targetUser}" not found.`; 
        }
  
        const userData = searchResult[0]; 
        const { id } = userData; 
        const moderator = user.name; 
        const banExpiration = duration > 0 ? new Date(Date.now() + duration * 1000) : null; 
  
        await query('UPDATE Users SET banned = 1, moderator = ?, ban_expiration = ?, ban_reason = ? WHERE id = ?', [moderator, banExpiration, reason, id]);
  
        this.logBanAction(moderator, userData.name, reason, durationArg);
  
        if (duration > 0) {
          setTimeout(async () => {
            await query('UPDATE Users SET banned = 0, moderator = NULL, ban_expiration = NULL WHERE id = ?', [id]);
          }, duration * 1000); 
        }
  
        this.broadcastChatMessage(
          'info',
          `User "${userData.name}" has been banned for ${this.formatDuration(duration)} for: ${reason}`,
          channelId,
          this.infoUserId
        );
  
        return null;
      }

      case 'unban': {
        if (args.length < 1) {
          return 'Usage: /unban <username_or_id>'; 
        }

        const targetUser = args.pop(); 
        let searchResult;

        if (!isNaN(targetUser)) {
          searchResult = await query('SELECT * FROM Users WHERE id = ?', [targetUser]);
        } else {
          searchResult = await query('SELECT * FROM Users WHERE name = ?', [targetUser]);
        }

        if (!searchResult || searchResult.length === 0) {
          return `User "${targetUser}" not found.`; 
        }

        const { id, name, banned } = searchResult[0]; 

        if (banned === 0) {
          return `User "${name}" is not banned.`; 
        }

        await query('UPDATE Users SET banned = 0, moderator = NULL, ban_expiration = NULL WHERE id = ?', [id]);

        this.broadcastChatMessage(
          'info',
          `User "${name}" has been unbanned.`,
          channelId,
          this.infoUserId
        );

        // Log the unban action
        this.logUnbanAction(user.name, name);

        return null;
      }

      case 'reason': {
        if (args.length < 1) {
          return 'Usage: /reason <username_or_id>'; 
        }

        const targetUser = args.pop(); 
        let searchResult;

        if (!isNaN(targetUser)) {
          searchResult = await query('SELECT * FROM Users WHERE id = ?', [targetUser]);
        } else {
          searchResult = await query('SELECT * FROM Users WHERE name = ?', [targetUser]);
        }

        if (!searchResult || searchResult.length === 0) {
          return `User "${targetUser}" not found.`; 
        }

        const userData = searchResult[0]; 

        // Check if the user is banned
        if (userData.banned === 1) {
          // Fetch ban details
          const banInfo = await query('SELECT ban_reason, ban_expiration, moderator FROM Users WHERE id = ?', [userData.id]);

        if (banInfo.length > 0) {
          const banDetails = banInfo[0];
            const expiration = banDetails.ban_expiration ? moment(banDetails.ban_expiration).format('YYYY-MM-DD HH:mm:ss') : 'Permanent';
            return `User "${userData.name}" is banned for: ${banDetails.ban_reason}, expires at: ${expiration}, moderated by: ${banDetails.moderator}`;
          }
        } else if (userData.banned === 0) {
          return `User "${userData.name}" is not banned.`; 
        }

        return `User "${userData.name}" has an unknown ban status.`; // Fallback for unexpected cases
      }

      case 'chatcd': {
        if (args.length < 1) {
          return 'Usage: /chatcd <seconds>';
        }
        const seconds = parseInt(args[0], 10);
        if (isNaN(seconds) || seconds < 0) {
          return 'Please provide a valid number of seconds';
        }
        this.channelCooldowns[channelId] = seconds;
        this.broadcastChatMessage(
          'info',
          `Chat cooldown set to ${seconds} seconds by ${initiator}`,
          channelId,
          this.infoUserId
        );
        return null;
      }

      default:
        return `Couldn't parse command ${cmd}`;
    }
  }

  parseDuration(durationStr) {
    const regex = /^(\d+)([dwmqmys])$/;
    const match = durationStr.match(regex);
    if (!match) return null;

    const value = parseInt(match[1], 10);
    const unit = match[2];

    switch (unit) {
      case 'd': return value * 86400;
      case 'w': return value * 604800;
      case 'm': return value * 2592000;
      case 'mn': return value * 60;
      case 'y': return value * 31536000;
      case 's': return value;
      default: return null;
    }
  }

  logBanAction(moderator, username, reason, duration) {
    const logDir = '/root/pixelplanet/dist/log/moderation/';
    const logFileName = `modtools-bans-${moment().format('YYYY-MM-DD')}.log`;
    const logFilePath = path.join(logDir, logFileName);
    const logMessage = `Moderator ${moderator} banned user ${username} for reason "${reason}" until ${duration} seconds\n`;

    if (!fs.existsSync(logDir)) {
      fs.mkdirSync(logDir, { recursive: true });
    }

    fs.appendFileSync(logFilePath, logMessage);

    this.scheduleLogFileDeletion(logFilePath);
  }

  scheduleLogFileDeletion(logFilePath) {
    const oneWeek = 7 * 24 * 60 * 60 * 1000; 
    setTimeout(() => {
      if (fs.existsSync(logFilePath)) {
        fs.unlinkSync(logFilePath); 
      }
    }, oneWeek);
  }

  logUnbanAction(moderator, username) {
    const logDir = '/root/pixelplanet/dist/log/moderation/';
    const logFileName = `modtools-bans-${moment().format('YYYY-MM-DD')}.log`;
    const logFilePath = path.join(logDir, logFileName);
    const logMessage = `Moderator ${moderator} unbanned user ${username}\n`;

    if (!fs.existsSync(logDir)) {
      fs.mkdirSync(logDir, { recursive: true });
    }

    fs.appendFileSync(logFilePath, logMessage);
  }

  // Add method to format time remaining
  formatTimeRemaining(ms) {
    const hours = Math.floor(ms / (60 * 60 * 1000));
    const minutes = Math.floor((ms % (60 * 60 * 1000)) / (60 * 1000));
    const seconds = Math.floor((ms % (60 * 1000)) / 1000);
    
    let timeStr = '';
    if (hours > 0) timeStr += `${hours} hours `;
    if (minutes > 0) timeStr += `${minutes} minutes `;
    if (seconds > 0) timeStr += `${seconds} seconds`;
    return timeStr.trim();
  }

  // Update the handleVoidCommand method to match /void endpoint timing
  handleVoidCommand(message) {
    // Check for "when void" command
    if (this.voidTimeRegex.test(message)) {
      if (!this.voidEvent || !this.voidEvent.nextStart) {
        return 'No void event is currently scheduled.';
      }

      const now = Date.now();
      const timeUntilEvent = this.voidEvent.nextStart - now;
      
      switch (this.voidEvent.phase) {
        case 'waiting':
          const hours = Math.floor(timeUntilEvent / (1000 * 60 * 60));
          const minutes = Math.floor((timeUntilEvent % (1000 * 60 * 60)) / (1000 * 60));
          const seconds = Math.floor((timeUntilEvent % (1000 * 60)) / 1000);
          
          let timeStr = '';
          if (hours > 0) timeStr += `${hours}h `;
          if (minutes > 0) timeStr += `${minutes}m `;
          if (seconds > 0) timeStr += `${seconds}s`;
          
          return `Next void event begins in ${timeStr.trim()}`;
          
        case 'starting':
          return 'The void is about to appear! Get ready to defend!';
          
        case 'active':
          return 'The void is currently active! Defend your pixels!';
          
        case 'ended':
          return 'The void event has ended. Wait for the next one!';
          
        default:
          return 'Unable to determine void event status.';
      }
    }

    // Check for "where void" command
    if (this.voidLocationRegex.test(message)) {
      if (!this.voidEvent) {
        return 'No void event information available.';
      }
      
      const { x, y } = this.voidEvent.location;
      
      switch (this.voidEvent.phase) {
        case 'waiting':
          return 'The void location will be revealed when the event starts.';
          
        case 'starting':
        case 'active':
          return `The void is located at coordinates (${x}, ${y}).`;
          
        case 'ended':
          return 'The void has disappeared. Wait for the next event!';
          
        default:
          return 'Unable to determine void location.';
      }
    }

    return null;
  }

  /*
   * User.ttag for translation has to be set, this is just the case
   * in SocketServer for websocket connectionss
   * @param user User object
   * @param message string of message
   * @param channelId integer of channel
   * @return error message if unsuccessful, otherwise null
   */
  async sendMessage(
    user,
    message,
    channelId,
  ) {
    const { id } = user;
    const { t } = user.ttag;
    const { name } = user;
    const pixelCount = await getPixelCount(id);
    if (pixelCount < 1000 && user.userlvl === 0) {
      return t`You need atleast 1000 pixels to chat. Right now you have ${pixelCount} pixels.`;
    }

    if (!name || !id) {
      return null;
    }
    const country = user.regUser.flag || 'xx';

    // Check for chat cooldown
    if (this.channelCooldowns[channelId]) {
      if (!user.lastMessageTime) {
        user.lastMessageTime = {};
      }
      const now = Date.now();
      const lastMessageTime = user.lastMessageTime[channelId] || 0;
      const cooldownMs = this.channelCooldowns[channelId] * 1000;
      
      if (now - lastMessageTime < cooldownMs) {
        const waitTime = Math.ceil((cooldownMs - (now - lastMessageTime)) / 1000);
        return t`There is a cooldown on this chat channel, Please try again in ${waitTime}s`;
      }
      user.lastMessageTime[channelId] = now;
    }

    const userCheck = await query('SELECT banned FROM Users WHERE id = ?', [id]);
    if (userCheck.length > 0 && userCheck[0].banned === 1) {
      return t`You are banned, You can not type`;
    }

    if (name.trim() === ''
      || (this.autobanPhrase && message.includes(this.autobanPhrase))
    ) {
      const { ipSub } = user;
      if (!user.banned) {
        banIP(ipSub, 'CHATBAN', 0, 1);
        mute(id);
        logger.info(`CHAT AUTOBANNED: ${ipSub}`);
        user.banned = true;
      }
      return 'nope';
    }

    if (!user.userlvl) {
      const [allowed, needProxycheck] = await allowedChat(
        channelId,
        id,
        user.ipSub,
        country,
      );
      if (allowed) {
        logger.info(
          `${name} / ${user.ip} tried to send chat message but is not allowed`,
        );
        if (allowed === 1) {
          return t`You can not send chat messages while using a proxy`;
        } if (allowed === 100 && user.userlvl === 0) {
          return t`Your country is temporary muted from this chat channel`;
        } if (allowed === 101) {
          // eslint-disable-next-line max-len
          return t`You are permanently muted, join our guilded to appeal the mute`;
        } if (allowed === 2) {
          return t`You are banned`;
        } if (allowed === 3) {
          return t`Your Internet Provider is banned`;
        } if (allowed < 0) {
          const ttl = -allowed;
          if (ttl > 120) {
            const timeMin = Math.round(ttl / 60);
            return t`You are muted for another ${timeMin} minutes`;
          }
          return t`You are muted for another ${ttl} seconds`;
        }
      }
      if (needProxycheck) {
        isIPAllowed(user.ip);
      }
    } else if (message.charAt(0) === '/') {
      return this.adminCommands(message, channelId, user);
    }

    if (!user.rateLimiter) {
      user.rateLimiter = new RateLimiter(20, 15, true);
    }
    const waitLeft = user.rateLimiter.tick();
    if (waitLeft) {
      const waitTime = Math.floor(waitLeft / 1000);
      // eslint-disable-next-line max-len
      return t`You are sending messages too fast, you have to wait ${waitTime}s :(`;
    }

    if (!this.userHasChannelAccess(user, channelId)) {
      return t`You don\'t have access to this channel`;
    }

    let displayCountry = country;
    if (user.userlvl !== 0) {
      displayCountry = 'zz';
    } else if (user.id === 2927) {
      /*
       * hard coded flags
       * TODO make it possible to modify user flags
       */
      displayCountry = 'bt';
    } else if (user.id === 41030) {
      displayCountry = 'to';
    } else if (user.id === 1384) {
      displayCountry = 'fa';
    }

    if (USE_MAILER && !user.regUser.verified) {
      return t`Your mail has to be verified in order to chat`;
    }

    for (let i = 0; i < this.substitutes.length; i += 1) {
      const substitute = this.substitutes[i];
      message = message.replace(substitute.regexp, substitute.replace);
    }

    if (message.length > 200) {
      // eslint-disable-next-line max-len
      return t`You can\'t send a message this long :(`;
    }

    if (message.match(this.cyrillic) && channelId === this.enChannelId) {
      return t`Please use int channel`;
    }
    
    if (user.last_message && user.last_message === message) {
      user.message_repeat += 1;
      if (user.message_repeat >= 4) {
        this.mute(name, { duration: 60, printChannel: channelId });
        user.message_repeat = 0;
        return t`Stop flooding.`;
      }
    } else {
      user.message_repeat = 0;
      user.last_message = message;
    }

    message = message.trim(); // Trim leading and trailing spaces

    logger.info(
      `Received chat message ${message} from ${name} / ${user.ip}`,
    );

    // Check for void commands
    const voidResponse = this.handleVoidCommand(message);
    if (voidResponse) {
      // Return the response instead of broadcasting
      return voidResponse;
    }

    // Process mentions in the message
    const mentionRegex = /@(\w+)/g;
    let matches = message.match(mentionRegex);
    
    if (matches) {
      // Convert @username to proper mention format
      for (const match of matches) {
        const username = match.substring(1); // Remove @ symbol
        try {
          const searchResult = await findIdByNameOrId(username);
          if (searchResult) {
            const { name: foundName, id: foundId } = searchResult;
            // Replace @username with @[username](id) format
            message = message.replace(
              match,
              `@[${escapeMd(foundName)}](${foundId})`
            );
          }
        } catch (error) {
          logger.error(`Error processing mention for ${username}: ${error.message}`);
        }
      }
    }

    this.broadcastChatMessage(
      name,
      message,
      channelId,
      id,
      displayCountry,
    );
    return null;
  }

  broadcastChatMessage(...args) {
    return this.chatMessageBuffer.broadcastChatMessage(...args);
  }

  async mute(nameOrId, opts) {
    const timeMin = opts.duration || null;
    const initiator = opts.initiator || null;
    const printChannel = opts.printChannel || null;

    const searchResult = await findIdByNameOrId(nameOrId);
    if (!searchResult) {
      return `Couldn't find user ${nameOrId}`;
    }
    const { name, id } = searchResult;
    const userPing = `@[${escapeMd(name)}](${id})`;

    mute(id, timeMin);
    if (printChannel) {
      if (timeMin) {
        this.broadcastChatMessage(
          'info',
          (initiator)
            ? `${userPing} has been muted for ${timeMin}min by ${initiator}`
            : `${userPing} has been muted for ${timeMin}min`,
          printChannel,
          this.infoUserId,
        );
      } else {
        this.broadcastChatMessage(
          'info',
          (initiator)
            ? `${userPing} has been muted forever by ${initiator}`
            : `${userPing} has been muted forever`,
          printChannel,
          this.infoUserId,
        );
      }
    }
    logger.info(`Muted user ${userPing}`);
    return null;
  }

  async unmute(nameOrId, opts) {
    const initiator = opts.initiator || null;
    const printChannel = opts.printChannel || null;

    const searchResult = await findIdByNameOrId(nameOrId);
    if (!searchResult) {
      return `Couldn't find user ${nameOrId}`;
    }
    const { name, id } = searchResult;
    const userPing = `@[${escapeMd(name)}](${id})`;

    const succ = await unmute(id);
    if (!succ) {
      return `User ${userPing} is not muted`;
    }
    if (printChannel) {
      this.broadcastChatMessage(
        'info',
        (initiator)
          ? `${userPing} has been unmuted by ${initiator}`
          : `${userPing} has been unmuted`,
        printChannel,
        this.infoUserId,
      );
    }
    logger.info(`Unmuted user ${userPing}`);
    return null;
  }
}

export default new ChatProvider();
