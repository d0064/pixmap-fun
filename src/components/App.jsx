/**
 * Main App
 */

import React, { useState, useEffect } from 'react';
import { Provider } from 'react-redux';
import { createRoot } from 'react-dom/client';
import { IconContext } from 'react-icons';
import socketClient from '../socket/SocketClient';

import Style from './Style';
import CoordinatesBox from './CoordinatesBox';
import CanvasSwitchButton from './buttons/CanvasSwitchButton';
import OnlineBox from './OnlineBox';
import ChatButton from './buttons/ChatButton';
import Menu from './Menu';
import UI from './UI';
import ExpandMenuButton from './buttons/ExpandMenuButton';
import WindowManager from './WindowManager';
import AnnouncementModal from './AnnouncementModal';

const iconContextValue = { style: { verticalAlign: 'middle' } };

const App = () => {
  const [announcement, setAnnouncement] = useState(null);

  useEffect(() => {
    // Listen for announcement messages
    function handleAnnouncement(message) {
      try {
        // If the server sends as JSON string, parse it
        const data = typeof message === 'string' ? JSON.parse(message) : message;
        if (data.type === 'announcement') {
          setAnnouncement({ message: data.message, username: data.username });
        }
      } catch (e) {}
    }

    // Patch the socket to listen for raw messages
    const origOnMessage = socketClient.ws?.onmessage;
    if (socketClient.ws) {
      socketClient.ws.addEventListener('message', (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data.type === 'announcement') {
            setAnnouncement({ message: data.message, username: data.username });
          }
        } catch (e) {
          // not an announcement, ignore
        }
      });
    }

    return () => {
      // No need to clean up, as the socket will persist for the app's lifetime
    };
  }, []);

  return (
    <>
      <Style />
      <IconContext.Provider value={iconContextValue}>
        <CanvasSwitchButton />
        <Menu />
        <ChatButton />
        <OnlineBox />
        <CoordinatesBox />
        <ExpandMenuButton />
        <UI />
        <WindowManager />
        <AnnouncementModal />
      </IconContext.Provider>
    </>
  );
};

function renderApp(domParent, store) {
  const root = createRoot(domParent);
  root.render(
    <Provider store={store}>
      <App />
    </Provider>,
  );
}

export default renderApp;
