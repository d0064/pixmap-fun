import React, { useEffect, useState } from 'react';
import { t } from 'ttag';
import announcementManager from '../core/AnnouncementManager';

const AnnouncementModal = () => {
  const [currentAnnouncement, setCurrentAnnouncement] = useState(null);

  useEffect(() => {
    const handleAnnouncement = (announcement) => {
      setCurrentAnnouncement(announcement);
    };

    announcementManager.on('announcement', handleAnnouncement);

    return () => {
      announcementManager.off('announcement', handleAnnouncement);
    };
  }, []);

  if (!currentAnnouncement) return null;

  return (
    <div className="announcement-modal">
      <div className="announcement-content">
        <div className="announcement-header">
          <h2>{t`Official Announcement`}</h2>
          <div className="close-button" onClick={() => setCurrentAnnouncement(null)}>
            ×
          </div>
        </div>
        <div className="announcement-body">
          <div className="announcement-meta">
            <span className="username">{currentAnnouncement.username}</span>
            <span className="timestamp">
              {new Date(currentAnnouncement.timestamp).toLocaleString()}
            </span>
          </div>
          <div className="announcement-message">{currentAnnouncement.message}</div>
        </div>
      </div>
      <style jsx>{`
        .announcement-modal {
          position: fixed;
          top: 0;
          left: 0;
          right: 0;
          bottom: 0;
          background: rgba(0, 0, 0, 0.8);
          display: flex;
          justify-content: center;
          align-items: center;
          z-index: 1000;
        }
        .announcement-content {
          background: white;
          padding: 20px;
          border-radius: 8px;
          max-width: 600px;
          width: 90%;
          box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);
        }
        .announcement-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 20px;
        }
        .announcement-header h2 {
          margin: 0;
          color: #333;
        }
        .close-button {
          cursor: pointer;
          font-size: 24px;
          color: #666;
        }
        .close-button:hover {
          color: #333;
        }
        .announcement-meta {
          margin-bottom: 15px;
          color: #666;
        }
        .username {
          font-weight: bold;
          margin-right: 10px;
        }
        .announcement-message {
          font-size: 16px;
          line-height: 1.5;
          color: #333;
        }
      `}</style>
    </div>
  );
};

export default AnnouncementModal;
