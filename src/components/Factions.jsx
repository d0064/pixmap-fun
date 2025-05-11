import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useSelector } from 'react-redux';
import { t } from 'ttag';

const Factions = () => {
  const [factions, setFactions] = useState([]);
  const [topFactions, setTopFactions] = useState([]);
  const [invites, setInvites] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [selectedFaction, setSelectedFaction] = useState(null);
  const user = useSelector(state => state.user);
  
  const [newFaction, setNewFaction] = useState({
    name: '',
    description: '',
    flag: null
  });

  const [previewImage, setPreviewImage] = useState(null);

  useEffect(() => {
    fetchFactions();
    fetchInvites();
  }, []);

  const fetchFactions = async () => {
    try {
      setLoading(true);
      const response = await axios.get('/api/factions/top');
      setTopFactions(response.data);
      setLoading(false);
    } catch (error) {
      setError(error.response?.data?.error || t`Failed to fetch factions`);
      setLoading(false);
    }
  };

  const fetchInvites = async () => {
    try {
      const response = await axios.get('/api/factions/invites');
      setInvites(response.data);
    } catch (error) {
      console.error('Failed to fetch invites:', error);
    }
  };

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      if (file.size > 1024 * 1024) {
        setError(t`Flag image must be less than 1MB`);
        return;
      }
      if (!['image/jpeg', 'image/png'].includes(file.type)) {
        setError(t`Only JPEG and PNG images are allowed`);
        return;
      }
      setNewFaction(prev => ({ ...prev, flag: file }));
      
      const reader = new FileReader();
      reader.onloadend = () => {
        setPreviewImage(reader.result);
      };
      reader.readAsDataURL(file);
      setError('');
    }
  };

  const handleCreateFaction = async (e) => {
    e.preventDefault();
    try {
      if (user.totalPixels < 200000) {
        setError(t`You need at least 200,000 pixels to create a faction`);
        return;
      }

      const formData = new FormData();
      formData.append('name', newFaction.name);
      formData.append('description', newFaction.description);
      if (newFaction.flag) {
        formData.append('flag', newFaction.flag);
      }

      await axios.post('/api/factions', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });

      setNewFaction({ name: '', description: '', flag: null });
      setPreviewImage(null);
      fetchFactions();
      setError('');
    } catch (error) {
      setError(error.response?.data?.error || t`Failed to create faction`);
    }
  };

  const handleInviteResponse = async (inviteId, status) => {
    try {
      await axios.post(`/api/factions/invites/${inviteId}`, { status });
      fetchInvites();
      fetchFactions();
    } catch (error) {
      setError(error.response?.data?.error || t`Failed to respond to invite`);
    }
  };

  const handleJoinRequest = async (factionId) => {
    try {
      await axios.post(`/api/factions/${factionId}/join`);
      fetchFactions();
    } catch (error) {
      setError(error.response?.data?.error || t`Failed to send join request`);
    }
  };

  const handleTransferLeadership = async (memberId) => {
    try {
      await axios.post(`/api/factions/${selectedFaction.id}/transfer`, { memberId });
      fetchFactions();
      setSelectedFaction(null);
    } catch (error) {
      setError(error.response?.data?.error || t`Failed to transfer leadership`);
    }
  };

  const handleKickMember = async (memberId) => {
    try {
      await axios.post(`/api/factions/${selectedFaction.id}/kick`, { memberId });
      fetchFactions();
    } catch (error) {
      setError(error.response?.data?.error || t`Failed to kick member`);
    }
  };

  if (loading) {
    return (
      <div className="loading">
        <div className="loading-spinner"></div>
        <p>{t`Loading factions...`}</p>
      </div>
    );
  }

  return (
    <div className="window-content">
      {error && (
        <div className="error-message">
          {error}
        </div>
      )}

      <div className="window-section">
        <h3>{t`Create New Faction`}</h3>
        <form onSubmit={handleCreateFaction} className="form">
          <div className="form-group">
            <input
              type="text"
              placeholder={t`Faction Name (3-20 characters)`}
              value={newFaction.name}
              onChange={e => setNewFaction({...newFaction, name: e.target.value})}
              maxLength={20}
              minLength={3}
              pattern="[A-Za-z0-9]+"
              required
            />
          </div>
          <div className="form-group">
            <textarea
              placeholder={t`Description (optional, max 150 characters)`}
              value={newFaction.description}
              onChange={e => setNewFaction({...newFaction, description: e.target.value})}
              maxLength={150}
            />
          </div>
          <div className="form-group">
            <input
              type="file"
              accept=".png,.jpg,.jpeg"
              onChange={handleFileChange}
              id="flag-upload"
            />
            <label htmlFor="flag-upload" className="button">
              {t`Choose Flag Image`}
            </label>
          </div>
          {previewImage && (
            <div className="image-preview">
              <img src={previewImage} alt="Flag preview" />
            </div>
          )}
          <button type="submit" className="button primary">
            {t`Create Faction`}
          </button>
        </form>
      </div>

      {invites.length > 0 && (
        <div className="window-section">
          <h3>{t`Pending Invites`}</h3>
          <div className="invites-list">
            {invites.map(invite => (
              <div key={invite.id} className="invite-item">
                <div className="invite-info">
                  <h4>{invite.Faction.name}</h4>
                  <p>{t`Invited by`}: {invite.inviter}</p>
                </div>
                <div className="invite-actions">
                  <button 
                    className="button success"
                    onClick={() => handleInviteResponse(invite.id, 'accepted')}
                  >
                    {t`Accept`}
                  </button>
                  <button 
                    className="button danger"
                    onClick={() => handleInviteResponse(invite.id, 'rejected')}
                  >
                    {t`Reject`}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="window-section">
        <h3>{t`Top Factions`}</h3>
        <div className="factions-grid">
          {topFactions.map(faction => (
            <div key={faction.id} className="faction-card">
              {faction.flagPath && (
                <img
                  src={`/public/factions/${faction.flagPath}`}
                  alt={`${faction.name} flag`}
                  loading="lazy"
                />
              )}
              <h4>{faction.name}</h4>
              {faction.description && (
                <p className="faction-description">{faction.description}</p>
              )}
              <div className="faction-stats">
                <div className="stat-item">
                  <span className="stat-label">{t`Total Pixels`}</span>
                  <span className="stat-value">
                    {faction.totalPixels.toLocaleString()}
                  </span>
                </div>
                <div className="stat-item">
                  <span className="stat-label">{t`Daily Pixels`}</span>
                  <span className="stat-value">
                    {faction.dailyPixels.toLocaleString()}
                  </span>
                </div>
                <div className="stat-item">
                  <span className="stat-label">{t`Members`}</span>
                  <span className="stat-value">
                    {faction.Users.length}
                  </span>
                </div>
              </div>
              {!user.factionId && (
                <button 
                  className="button primary"
                  onClick={() => handleJoinRequest(faction.id)}
                >
                  {t`Request to Join`}
                </button>
              )}
              {user.factionId === faction.id && (
                <button 
                  className="button"
                  onClick={() => setSelectedFaction(faction)}
                >
                  {t`Manage Faction`}
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      {selectedFaction && (
        <div className="window-section">
          <h3>{t`Manage Faction`}</h3>
          <div className="faction-management">
            <h4>{selectedFaction.name}</h4>
            <div className="members-list">
              <h5>{t`Members`}</h5>
              {selectedFaction.Users.map(member => (
                <div key={member.id} className="member-item">
                  <span className="member-name">{member.username}</span>
                  <span className="member-pixels">{member.totalPixels.toLocaleString()} {t`pixels`}</span>
                  {selectedFaction.leader === user.id && member.id !== user.id && (
                    <div className="member-actions">
                      <button 
                        className="button warning"
                        onClick={() => handleTransferLeadership(member.id)}
                      >
                        {t`Make Leader`}
                      </button>
                      <button 
                        className="button danger"
                        onClick={() => handleKickMember(member.id)}
                      >
                        {t`Kick`}
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
            <button 
              className="button"
              onClick={() => setSelectedFaction(null)}
            >
              {t`Close`}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

// Add loading spinner keyframes
const styleSheet = document.createElement('style');
styleSheet.textContent = `
  @keyframes spin {
    0% { transform: rotate(0deg); }
    100% { transform: rotate(360deg); }
  }
  
  .loading-spinner {
    width: 50px;
    height: 50px;
    border: 5px solid rgba(255, 255, 255, 0.1);
    border-top-color: #4a90e2;
    border-radius: 50%;
    animation: spin 1s linear infinite;
    margin: 20px auto;
  }
`;
document.head.appendChild(styleSheet);

export default Factions;
