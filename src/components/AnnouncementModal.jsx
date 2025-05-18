import React, { useEffect } from 'react';
import { useDispatch } from 'react-redux';
import { t } from 'ttag';
import socketClient from '../socket/SocketClient';
import { openWindow } from '../store/actions/windows';

const AnnouncementModal = () => {
  const dispatch = useDispatch();

  useEffect(() => {
    function handleAnnouncement(event) {
      try {
        // Handle both text and binary messages
        const data = event.data instanceof ArrayBuffer 
          ? new TextDecoder().decode(event.data)
          : event.data;

        // Try to parse as JSON
        try {
          const jsonData = JSON.parse(data);
          if (jsonData.type === 'announcement') {
            dispatch(openWindow(
              'ALERT',
              t`Announcement from ${jsonData.username}`,
              {
                message: jsonData.message,
                type: 'info'
              },
              true // fullscreen
            ));
          }
        } catch (e) {
          // Not JSON, check if it's a text announcement
          if (typeof data === 'string' && data.startsWith('announcement,')) {
            const [_, message, username] = data.split(',');
            dispatch(openWindow(
              'ALERT',
              t`Announcement from ${username}`,
              {
                message,
                type: 'info'
              },
              true // fullscreen
            ));
          }
        }
      } catch (e) {
        // Silently ignore errors
      }
    }

    // Attach listener to WebSocket
    if (socketClient.ws) {
      socketClient.ws.addEventListener('message', handleAnnouncement);
    }

    // Set up interval to check WebSocket connection
    const checkConnection = setInterval(() => {
      if (socketClient.ws && socketClient.ws.readyState === WebSocket.OPEN) {
        socketClient.ws.addEventListener('message', handleAnnouncement);
      }
    }, 1000);

    return () => {
      clearInterval(checkConnection);
      if (socketClient.ws) {
        socketClient.ws.removeEventListener('message', handleAnnouncement);
      }
    };
  }, [dispatch]);

  return null; // This component doesn't render anything directly
};

export default AnnouncementModal;
