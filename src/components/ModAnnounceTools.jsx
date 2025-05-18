import React, { useState } from 'react';
import { t } from 'ttag';
import socketClient from '../socket/SocketClient';

function ModAnnounceTools() {
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [response, setResponse] = useState(null);

  const handleSubmit = async () => {
    if (!message.trim() || submitting) return;
    
    setSubmitting(true);
    try {
      await socketClient.send('announcement', { message });
      setMessage('');
      setResponse(t`Announcement sent successfully!`);
      setTimeout(() => setResponse(null), 3000);
    } catch (error) {
      setResponse(t`Failed to send announcement: ${error.message}`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="content">
      {response && (
        <div className="respbox">
          <p>{response}</p>
          <span
            role="button"
            tabIndex={-1}
            className="modallink"
            onClick={() => setResponse(null)}
          >
            {t`Close`}
          </span>
        </div>
      )}
      <div className="announcement-sender">
        <h3>{t`Send Announcement`}</h3>
        <textarea
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder={t`Enter your announcement message here...`}
          rows="5"
          style={{ width: '100%', marginBottom: '10px' }}
        />
        <button
          type="button"
          onClick={handleSubmit}
          disabled={submitting || !message.trim()}
          style={{
            padding: '8px 16px',
            backgroundColor: '#4CAF50',
            color: 'white',
            border: 'none',
            borderRadius: '4px',
            cursor: submitting || !message.trim() ? 'not-allowed' : 'pointer',
            opacity: submitting || !message.trim() ? 0.7 : 1
          }}
        >
          {submitting ? t`Sending...` : t`Send Announcement`}
        </button>
      </div>
    </div>
  );
}

export default React.memo(ModAnnounceTools); 