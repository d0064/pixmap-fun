import React, { useState, useEffect } from 'react';
import { useSelector } from 'react-redux';
import { t } from 'ttag';
import { FaFlag, FaUsers, FaEdit, FaTrash, FaUserPlus, FaUserMinus, FaPlus, FaUpload, FaCrown } from 'react-icons/fa';
import axios from 'axios';

const Factions = () => {
  const [factions, setFactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedFaction, setSelectedFaction] = useState(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showTransferModal, setShowTransferModal] = useState(false);
  const [selectedMember, setSelectedMember] = useState(null);
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    flag: null
  });
  const [flagPreview, setFlagPreview] = useState(null);
  const [sortBy, setSortBy] = useState('pixels');

  const auth = useSelector((state) => state?.auth || {});
  const ranks = useSelector((state) => state?.ranks || {});
  const user = useSelector((state) => state?.user || {});
  const totalPixels = ranks?.totalPixels || 0;

  // Check if user is already in a faction
  const isInFaction = factions.some(faction => 
    faction.members.some(member => member.id === user?.id)
  );

  // Check if user owns a faction
  const ownsFaction = factions.some(faction => faction.owner.id === user?.id);

  // Simplified condition for creating faction
  const canCreateFaction = user?.id && totalPixels >= 200000 && !isInFaction;

  const fetchFactions = async () => {
    try {
      const response = await fetch('/api/faction/list');
      const data = await response.json();
      if (!data.success) {
        setError(data.error || t`Failed to fetch factions`);
      } else {
        setFactions(data.factions);
      }
    } catch (err) {
      setError(t`Failed to fetch factions`);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchFactions();
    // Set up interval to refresh factions every 5 minutes
    const interval = setInterval(fetchFactions, 300000);
    return () => clearInterval(interval);
  }, []);

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setFlagPreview(reader.result);
        setFormData({ ...formData, flag: reader.result });
      };
      reader.readAsDataURL(file);
    }
  };

  const handleCreateFaction = async (e) => {
    e.preventDefault();
    try {
      const response = await fetch('/api/faction/create', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(formData),
      });
      const data = await response.json();
      if (data.error) {
        setError(data.error);
      } else {
        setShowCreateModal(false);
        setFormData({ name: '', description: '', flag: null });
        setFlagPreview(null);
        fetchFactions();
      }
    } catch (err) {
      setError(t`Failed to create faction`);
    }
  };

  const handleJoinFaction = async (factionId) => {
    try {
      const response = await fetch('/api/faction/join', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ factionId }),
      });
      const data = await response.json();
      if (data.error) {
        setError(data.error);
      } else {
        fetchFactions();
      }
    } catch (err) {
      setError(t`Failed to join faction`);
    }
  };

  const handleLeaveFaction = async (factionId) => {
    try {
      const response = await fetch('/api/faction/leave', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ factionId }),
      });
      const data = await response.json();
      if (data.error) {
        setError(data.error);
      } else {
        fetchFactions();
      }
    } catch (err) {
      setError(t`Failed to leave faction`);
    }
  };

  const handleUpdateFaction = async (e) => {
    e.preventDefault();
    try {
      const response = await fetch('/api/faction/update', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          factionId: selectedFaction.id,
          ...formData,
        }),
      });
      const data = await response.json();
      if (data.error) {
        setError(data.error);
      } else {
        setShowEditModal(false);
        setFormData({ name: '', description: '', flag: null });
        fetchFactions();
      }
    } catch (err) {
      setError(t`Failed to update faction`);
    }
  };

  const handleDeleteFaction = async (factionId) => {
    if (!window.confirm(t`Are you sure you want to delete this faction?`)) {
      return;
    }
    try {
      const response = await fetch('/api/faction/delete', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ factionId }),
      });
      const data = await response.json();
      if (data.error) {
        setError(data.error);
      } else {
        fetchFactions();
      }
    } catch (err) {
      setError(t`Failed to delete faction`);
    }
  };

  const handleKickMember = async (factionId, userId) => {
    if (!window.confirm(t`Are you sure you want to kick this member?`)) {
      return;
    }
    try {
      const response = await fetch('/api/faction/kick', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ factionId, userId }),
      });
      const data = await response.json();
      if (data.error) {
        setError(data.error);
      } else {
        fetchFactions();
      }
    } catch (err) {
      setError(t`Failed to kick member`);
    }
  };

  const handleTransferOwnership = async () => {
    try {
      const response = await fetch('/api/faction/transfer', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          factionId: selectedMember.factionId,
          newOwnerId: selectedMember.id
        }),
      });
      const data = await response.json();
      if (data.error) {
        setError(data.error);
      } else {
        setShowTransferModal(false);
        setSelectedMember(null);
        fetchFactions();
      }
    } catch (err) {
      setError(t`Failed to transfer ownership`);
    }
  };

  const formatNumber = (num) => {
    return num.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  };

  const calculateFactionPixels = (members) => {
    return members.reduce((total, member) => total + (member.totalPixels || 0), 0);
  };

  const calculateFactionDailyPixels = (members) => {
    return members.reduce((total, member) => total + (member.dailyPixels || 0), 0);
  };

  const sortFactions = (factions) => {
    switch (sortBy) {
      case 'pixels':
        return [...factions].sort((a, b) => calculateFactionPixels(b.members) - calculateFactionPixels(a.members));
      case 'dailyPixels':
        return [...factions].sort((a, b) => calculateFactionDailyPixels(b.members) - calculateFactionDailyPixels(a.members));
      case 'members':
        return [...factions].sort((a, b) => b.memberCount - a.memberCount);
      default:
        return factions;
    }
  };

  if (loading) {
    return (
      <div className="factions-container">
        <div className="loading">{t`Loading factions...`}</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="factions-container">
        <div className="error">{error}</div>
      </div>
    );
  }

  return (
    <div className="factions-container">
      <div className="factions-header">
        <h2>{t`Factions`}</h2>
        <div className="factions-controls">
          <select 
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="faction-sort-select"
          >
            <option value="pixels">{t`Sort by Total Pixels`}</option>
            <option value="dailyPixels">{t`Sort by Daily Pixels`}</option>
            <option value="members">{t`Sort by Member Count`}</option>
          </select>
          {canCreateFaction && (
            <button
              className="create-faction-btn"
              onClick={() => setShowCreateModal(true)}
            >
              <FaPlus /> {t`Create Faction`}
            </button>
          )}
        </div>
      </div>

      {factions.length === 0 ? (
        <div className="no-factions">
          <FaFlag size={48} />
          <h3>{t`No Factions Yet`}</h3>
          <p>{t`Be the first to create a faction!`}</p>
        </div>
      ) : (
        <div className="factions-list">
          {sortFactions(factions).map((faction) => (
            <div key={faction.id} className="faction-card">
              <div className="faction-header">
                {faction.flag && (
                  <img
                    src={faction.flag}
                    alt={t`Faction flag`}
                    className="faction-flag"
                  />
                )}
                <div className="faction-title-container">
                  <h3>{faction.name}</h3>
                  {faction.flag && (
                    <img
                      src={faction.flag}
                      alt={t`Faction flag`}
                      className="faction-flag-small"
                    />
                  )}
                  <div className="faction-stats">
                    <span className="total-pixels">
                      {t`Total Pixels`}: {formatNumber(calculateFactionPixels(faction.members))}
                    </span>
                    <span className="daily-pixels">
                      {t`Daily Pixels`}: {formatNumber(calculateFactionDailyPixels(faction.members))}
                    </span>
                  </div>
                </div>
                {user && faction.owner.id === user.id && (
                  <div className="faction-actions">
                    <button
                      onClick={() => {
                        setSelectedFaction(faction);
                        setFormData({
                          name: faction.name,
                          description: faction.description,
                          flag: faction.flag,
                        });
                        setShowEditModal(true);
                      }}
                      title={t`Edit Faction`}
                    >
                      <FaEdit />
                    </button>
                    <button
                      onClick={() => handleDeleteFaction(faction.id)}
                      title={t`Delete Faction`}
                    >
                      <FaTrash />
                    </button>
                  </div>
                )}
              </div>
              <p className="faction-description">
                {faction.description}
              </p>
              <div className="faction-info">
                <span>
                  <FaUsers /> {faction.memberCount} {t`members`}
                </span>
                <span>
                  <FaFlag /> {t`Owner`}: {faction.owner.name}
                </span>
              </div>
              {user && (
                <div className="faction-actions">
                  {faction.members.some((m) => m.id === user.id) ? (
                    <button
                      className="leave-btn"
                      onClick={() => handleLeaveFaction(faction.id)}
                    >
                      <FaUserMinus /> {t`Leave`}
                    </button>
                  ) : (
                    !isInFaction && (
                      <button
                        className="join-btn"
                        onClick={() => handleJoinFaction(faction.id)}
                      >
                        <FaUserPlus /> {t`Join`}
                      </button>
                    )
                  )}
                </div>
              )}
              {user && faction.members.some((m) => m.id === user.id) && (
                <div className="faction-members">
                  <h4>{t`Members`}</h4>
                  <ul>
                    {faction.members.map((member) => (
                      <li key={member.id} className="member-item">
                        <div className="member-name">
                          {member.name}
                          {member.id === faction.owner.id && <FaCrown className="owner-crown" />}
                        </div>
                        {faction.owner.id === user.id && member.id !== user.id && (
                          <div className="member-actions">
                            <button 
                              className="transfer-btn"
                              onClick={() => {
                                setSelectedMember({ ...member, factionId: faction.id });
                                setShowTransferModal(true);
                              }}
                            >
                              <FaCrown /> {t`Transfer Ownership`}
                            </button>
                            <button
                              className="kick-btn"
                              onClick={() => handleKickMember(faction.id, member.id)}
                            >
                              <FaUserMinus />
                            </button>
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {showCreateModal && (
        <div className="faction.modal">
          <div className="faction.modal-content">
            <h3>{t`Create Faction`}</h3>
            <form onSubmit={handleCreateFaction}>
              <div>
                <label>{t`Name`}</label>
                <input
                  type="text"
                  value={formData.name}
                  onChange={(e) =>
                    setFormData({ ...formData, name: e.target.value })
                  }
                  required
                  placeholder={t`Enter faction name`}
                />
              </div>
              <div>
                <label>{t`Description`}</label>
                <textarea
                  value={formData.description}
                  onChange={(e) =>
                    setFormData({ ...formData, description: e.target.value })
                  }
                  placeholder={t`Enter faction description`}
                />
              </div>
              <div>
                <label>{t`Faction Flag`}</label>
                <div className="file-upload">
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleFileChange}
                  />
                  {flagPreview ? (
                    <img
                      src={flagPreview}
                      alt={t`Flag preview`}
                      className="preview-image"
                    />
                  ) : (
                    <>
                      <FaUpload className="file-upload-icon" />
                      <div className="file-upload-text">
                        {t`Click or drag an image to upload`}
                      </div>
                    </>
                  )}
                </div>
              </div>
              <div className="faction.modal-actions">
                <button type="submit">{t`Create Faction`}</button>
                <button
                  type="button"
                  onClick={() => {
                    setShowCreateModal(false);
                    setFlagPreview(null);
                  }}
                >
                  {t`Cancel`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showEditModal && (
        <div className="faction.modal">
          <div className="faction.modal-content">
            <h3>{t`Edit Faction`}</h3>
            <form onSubmit={handleUpdateFaction}>
              <div>
                <label>{t`Name`}</label>
                <input
                  type="text"
                  value={formData.name}
                  onChange={(e) =>
                    setFormData({ ...formData, name: e.target.value })
                  }
                  required
                  placeholder={t`Enter faction name`}
                />
              </div>
              <div>
                <label>{t`Description`}</label>
                <textarea
                  value={formData.description}
                  onChange={(e) =>
                    setFormData({ ...formData, description: e.target.value })
                  }
                  placeholder={t`Enter faction description`}
                />
              </div>
              <div>
                <label>{t`Faction Flag`}</label>
                <div className="file-upload">
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleFileChange}
                  />
                  {flagPreview ? (
                    <img
                      src={flagPreview}
                      alt={t`Flag preview`}
                      className="preview-image"
                    />
                  ) : (
                    <>
                      <FaUpload className="file-upload-icon" />
                      <div className="file-upload-text">
                        {t`Click or drag an image to upload`}
                      </div>
                    </>
                  )}
                </div>
              </div>
              <div className="faction.modal-actions">
                <button type="submit">{t`Update Faction`}</button>
                <button
                  type="button"
                  onClick={() => {
                    setShowEditModal(false);
                    setFlagPreview(null);
                  }}
                >
                  {t`Cancel`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showTransferModal && selectedMember && (
        <div className="faction.modal">
          <div className="faction.modal-content">
            <h3>{t`Transfer Ownership`}</h3>
            <p>{t`Are you sure you want to transfer ownership to ${selectedMember.name}?`}</p>
            <div className="modal-actions">
              <button onClick={handleTransferOwnership}>{t`Confirm Transfer`}</button>
              <button onClick={() => {
                setShowTransferModal(false);
                setSelectedMember(null);
              }}>{t`Cancel`}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Factions; 