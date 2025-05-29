import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useSelector, useDispatch } from 'react-redux';
import { t } from 'ttag';

const Factions = () => {
  const dispatch = useDispatch();
  const [factions, setFactions] = useState([]);
  const [topFactions, setTopFactions] = useState([]);
  const [invites, setInvites] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [selectedFaction, setSelectedFaction] = useState(null);
  const [isEditing, setIsEditing] = useState(false);
  const user = useSelector(state => state.user);
  
  const [newFaction, setNewFaction] = useState({
    name: '',
    description: '',
    flag: null
  });

  const [previewImage, setPreviewImage] = useState(null);

  const [editForm, setEditForm] = useState({
    name: '',
    description: '',
    flag: null
  });

  const [joinRequests, setJoinRequests] = useState({});
  const [pendingRequests, setPendingRequests] = useState([]);

  useEffect(() => {
    fetchFactions();
    fetchInvites();
    fetchJoinRequests();
    fetchPendingRequests();
  }, []);

  const fetchFactions = async () => {
    try {
      setLoading(true);
      const response = await axios.get('/api/factions/top');
      setTopFactions(response.data.factions);
      
      // Get user data from the database
      const userResponse = await axios.get('/api/me');
      console.log('User data from /api/me:', userResponse.data);
      
      if (userResponse.data) {
        // Find user's faction from the top factions list
        const userFaction = response.data.factions.find(f => f.leaderId === userResponse.data.id);
        console.log('User faction:', userFaction);
        
        // Update Redux state with user data
        dispatch({
          type: 'SET_USER',
          payload: {
            ...user,
            id: userResponse.data.id,
            factionId: userFaction?.id,
            leaderId: userFaction?.leaderId
          }
        });
      }
      
      setLoading(false);
    } catch (error) {
      console.error('Error fetching data:', error);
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

  const fetchJoinRequests = async () => {
    try {
      const response = await axios.get(`/api/factions/join-requests`);
      const requests = {};
      response.data.forEach(request => {
        requests[request.factionId] = request.status;
      });
      setJoinRequests(requests);
    } catch (error) {
      console.error('Failed to fetch join requests:', error);
    }
  };

  const fetchPendingRequests = async () => {
    try {
      const response = await axios.get(`/api/factions/join-requests/pending`);
      setPendingRequests(response.data || []);
    } catch (error) {
      console.error('Failed to fetch pending requests:', error);
    }
  };

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      if (file.size > 3 * 1024 * 1024) { // 3MB limit
        setError(t`Flag image must be less than 3MB`);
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
      // First check if user already has a pending request
      if (joinRequests[factionId] === 'pending') {
        setError(t`You already have a pending request for this faction`);
        return;
      }

      // Send join request
      await axios.post(`/api/factions/${factionId}/join-request`);
      setJoinRequests(prev => ({
        ...prev,
        [factionId]: 'pending'
      }));
      fetchFactions();
    } catch (error) {
      console.error('Join request error:', error.response?.data);
      const errorMessage = error.response?.data?.error || t`Unknown error`;
      setError(t`Failed to send join request: ${errorMessage}`);
    }
  };

  const handleRequestResponse = async (requestId, status) => {
    try {
      await axios.post(`/api/factions/join-requests/${requestId}`, { status });
      fetchPendingRequests();
      fetchFactions();
    } catch (error) {
      console.error('Request response error:', error.response?.data);
      const errorMessage = error.response?.data?.error || t`Unknown error`;
      setError(t`Failed to respond to request: ${errorMessage}`);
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
      if (!window.confirm(t`Are you sure you want to kick this member?`)) {
        return;
      }
      await axios.post(`/api/factions/${selectedFaction.id}/kick`, { memberId });
      // Refresh the member list
      const response = await axios.get(`/api/factions/${selectedFaction.id}/members`);
      setSelectedFaction(prev => ({
        ...prev,
        Users: response.data || []
      }));
      fetchFactions();
    } catch (error) {
      console.error('Kick error:', error.response?.data);
      const errorMessage = error.response?.data?.error || t`Unknown error`;
      setError(t`Failed to kick member: ${errorMessage}`);
    }
  };

  const handleEditFaction = async (e) => {
    e.preventDefault();
    try {
      const formData = new FormData();
      formData.append('name', editForm.name);
      formData.append('description', editForm.description);
      if (editForm.flag) {
        if (editForm.flag.size > 3 * 1024 * 1024) { // 3MB limit
          setError(t`Flag image must be less than 3MB`);
          return;
        }
        formData.append('flag', editForm.flag);
      }

      const response = await axios.put(`/api/factions/${selectedFaction.id}`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });

      // Update the faction data with the new flag path
      if (response.data.flag_path) {
        setSelectedFaction(prev => ({
          ...prev,
          flag_path: response.data.flag_path
        }));
      }

      setIsEditing(false);
      fetchFactions();
      setError('');
    } catch (error) {
      setError(error.response?.data?.error || t`Failed to update faction`);
    }
  };

  const handleLeaveFaction = async (factionId) => {
    try {
      await axios.post(`/api/factions/leave`);
      fetchFactions();
    } catch (error) {
      setError(error.response?.data?.error || t`Failed to leave faction`);
    }
  };

  const handleOpenFactionManagement = async (faction) => {
    try {
      // Fetch faction details including members
      const response = await axios.get(`/api/factions/${faction.id}/members`);
      console.log('Members response:', response.data);
      setSelectedFaction({
        ...faction,
        Users: response.data || [] // The response is already the members array
      });
      setIsEditing(false); // Make sure we're not in edit mode
    } catch (error) {
      setError(error.response?.data?.error || t`Failed to fetch faction members`);
    }
  };

  const handleOpenFactionEdit = async (faction) => {
    try {
      // Fetch faction details including members
      const response = await axios.get(`/api/factions/${faction.id}/members`);
      console.log('Members response:', response.data);
      setSelectedFaction({
        ...faction,
        Users: response.data || [] // The response is already the members array
      });
      setIsEditing(true);
      setEditForm({
        name: faction.name,
        description: faction.description,
        flag: null
      });
      // Set preview image if faction has a flag
      if (faction.flag_path) {
        setPreviewImage(faction.flag_path);
      }
    } catch (error) {
      setError(error.response?.data?.error || t`Failed to fetch faction members`);
    }
  };

  const handleDeleteFaction = async () => {
    if (!window.confirm(t`Are you sure you want to delete this faction? This action cannot be undone.`)) {
      return;
    }
    try {
      // First check if user is the leader
      if (Number(selectedFaction.leaderId) !== Number(user.id)) {
        setError(t`Only the faction leader can delete the faction`);
        return;
      }

      const response = await axios.delete(`/api/factions/${selectedFaction.id}`);
      console.log('Delete response:', response.data);
      if (response.data.status === 'success') {
        setSelectedFaction(null);
        setIsEditing(false);
        fetchFactions();
      } else {
        const errorMessage = response.data.error || t`Unknown error`;
        setError(t`Failed to delete faction: ${errorMessage}`);
      }
    } catch (error) {
      console.error('Delete error:', error.response?.data);
      const errorMessage = error.response?.data?.error || t`Unknown error`;
      setError(t`Failed to delete faction: ${errorMessage}`);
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
              {faction.flag_path && (
                <img
                  src={faction.flag_path}
                  alt={`${faction.name} flag`}
                  className="faction-flag"
                  loading="lazy"
                />
              )}
              <div className="faction-info">
                <h4>{faction.name}</h4>
                {faction.description && (
                  <p className="faction-description">{faction.description}</p>
                )}
                <div className="faction-stats">
                  <div className="stat-item">
                    <span className="stat-label">{t`Total Pixels`}</span>
                    <span className="stat-value">
                      {faction.totalPixels?.toLocaleString() || 0}
                    </span>
                  </div>
                  <div className="stat-item">
                    <span className="stat-label">{t`Daily Pixels`}</span>
                    <span className="stat-value">
                      {faction.dailyPixels?.toLocaleString() || 0}
                    </span>
                  </div>
                  <div className="stat-item">
                    <span className="stat-label">{t`Members`}</span>
                    <span className="stat-value">
                      {faction.member_count || 0}
                    </span>
                  </div>
                </div>
              </div>
              <div className="faction-actions">
                {!user.factionId && (
                  <button 
                    className={`button ${joinRequests[faction.id] === 'pending' ? 'disabled' : 'primary'}`}
                    onClick={() => handleJoinRequest(faction.id)}
                    disabled={joinRequests[faction.id] === 'pending'}
                  >
                    {joinRequests[faction.id] === 'pending' ? t`Waiting for Approval` : t`Request to Join`}
                  </button>
                )}
                {faction.leaderId === user.id && (
                  <>
                    <button 
                      className="button"
                      onClick={() => handleOpenFactionManagement(faction)}
                    >
                      {t`Manage Faction`}
                    </button>
                    <button 
                      className="button primary"
                      onClick={() => handleOpenFactionEdit(faction)}
                    >
                      {t`Modify Faction`}
                    </button>
                  </>
                )}
                {user.factionId === faction.id && (
                  <button 
                    className="button danger"
                    onClick={() => handleLeaveFaction(faction.id)}
                  >
                    {t`Leave Faction`}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {selectedFaction && (
        <div className="window-section">
          <h3>{t`Manage Faction`}</h3>
          <div className="faction-management">
            <div className="faction-header">
              {selectedFaction.flag_path && (
                <img
                  src={selectedFaction.flag_path}
                  alt={`${selectedFaction.name} flag`}
                  className="faction-flag"
                  style={{ maxWidth: '200px', maxHeight: '200px' }}
                />
              )}
              <div className="faction-info">
                <h4>{selectedFaction.name}</h4>
                {selectedFaction.description && (
                  <p className="faction-description">{selectedFaction.description}</p>
                )}
                <div className="faction-stats">
                  <div className="stat-item">
                    <span className="stat-label">{t`Total Pixels`}</span>
                    <span className="stat-value">
                      {selectedFaction.totalPixels?.toLocaleString() || 0}
                    </span>
                  </div>
                  <div className="stat-item">
                    <span className="stat-label">{t`Daily Pixels`}</span>
                    <span className="stat-value">
                      {selectedFaction.dailyPixels?.toLocaleString() || 0}
                    </span>
                  </div>
                  <div className="stat-item">
                    <span className="stat-label">{t`Members`}</span>
                    <span className="stat-value">
                      {selectedFaction.member_count || 0}
                    </span>
                  </div>
                </div>
              </div>
            </div>
            
            {Number(selectedFaction.leaderId) === Number(user.id) && !isEditing && (
              <div className="faction-leader-actions">
                <button 
                  className="button primary"
                  onClick={() => {
                    setIsEditing(true);
                    setEditForm({
                      name: selectedFaction.name,
                      description: selectedFaction.description,
                      flag: null
                    });
                  }}
                >
                  {t`Modify Faction`}
                </button>
                <button 
                  className="button danger"
                  onClick={handleDeleteFaction}
                >
                  {t`Delete Faction`}
                </button>
              </div>
            )}

            {isEditing && (
              <form onSubmit={handleEditFaction} className="form">
                <div className="form-group">
                  <input
                    type="text"
                    placeholder={t`Faction Name (3-20 characters)`}
                    value={editForm.name}
                    onChange={e => setEditForm({...editForm, name: e.target.value})}
                    maxLength={20}
                    minLength={3}
                    pattern="[A-Za-z0-9]+"
                    required
                  />
                </div>
                <div className="form-group">
                  <textarea
                    placeholder={t`Description (optional, max 150 characters)`}
                    value={editForm.description}
                    onChange={e => setEditForm({...editForm, description: e.target.value})}
                    maxLength={150}
                  />
                </div>
                <div className="form-group">
                  <input
                    type="file"
                    accept=".png,.jpg,.jpeg"
                    onChange={e => {
                      const file = e.target.files[0];
                      if (file) {
                        setEditForm({...editForm, flag: file});
                        const reader = new FileReader();
                        reader.onloadend = () => {
                          setPreviewImage(reader.result);
                        };
                        reader.readAsDataURL(file);
                      }
                    }}
                    id="edit-flag-upload"
                  />
                  <label htmlFor="edit-flag-upload" className="button">
                    {t`Change Flag`}
                  </label>
                </div>
                {previewImage && (
                  <div className="image-preview">
                    <img src={previewImage} alt="Flag preview" style={{ maxWidth: '200px', maxHeight: '200px' }} />
                  </div>
                )}
                <div className="form-actions">
                  <button type="submit" className="button primary">
                    {t`Save Changes`}
                  </button>
                  <button 
                    type="button" 
                    className="button"
                    onClick={() => {
                      setIsEditing(false);
                      setPreviewImage(null);
                    }}
                  >
                    {t`Cancel`}
                  </button>
                </div>
              </form>
            )}

            <div className="members-list">
              <h5>{t`Members`}</h5>
              {selectedFaction.Users && selectedFaction.Users.length > 0 ? (
                selectedFaction.Users.map(member => (
                  <div key={member.id} className="member-item">
                    <div className="member-info">
                      <span className="member-name">{member.name}</span>
                      <span className="member-role">
                        {member.faction_role === 'leader' ? t`Leader` : t`Member`}
                      </span>
                      <span className="member-pixels">
                        {member.total_members || 0} {t`pixels`}
                      </span>
                      {Number(selectedFaction.leaderId) === Number(user.id) && member.id !== user.id && (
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
                  </div>
                ))
              ) : (
                <p>{t`No members found`}</p>
              )}
            </div>
            <button 
              className="button"
              onClick={() => {
                setSelectedFaction(null);
                setIsEditing(false);
                setPreviewImage(null);
              }}
            >
              {t`Close`}
            </button>
          </div>
        </div>
      )}

      {selectedFaction && Number(selectedFaction.leaderId) === Number(user.id) && (
        <div className="window-section">
          <h3>{t`Pending Join Requests`}</h3>
          <div className="requests-list">
            {pendingRequests
              .filter(request => request.factionId === selectedFaction.id)
              .map(request => (
                <div key={request.id} className="request-item">
                  <div className="request-info">
                    <span className="request-name">{request.userName}</span>
                    <span className="request-pixels">{request.totalPixels?.toLocaleString() || 0} {t`pixels`}</span>
                  </div>
                  <div className="request-actions">
                    <button 
                      className="button success"
                      onClick={() => handleRequestResponse(request.id, 'accepted')}
                    >
                      {t`Accept`}
                    </button>
                    <button 
                      className="button danger"
                      onClick={() => handleRequestResponse(request.id, 'rejected')}
                    >
                      {t`Decline`}
                    </button>
                  </div>
                </div>
              ))}
            {pendingRequests.filter(request => request.factionId === selectedFaction.id).length === 0 && (
              <p>{t`No pending requests`}</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default Factions;