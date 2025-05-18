/*
 * Menu to change user credentials
 */

import React, { useState, useCallback, useEffect } from 'react';
import { useSelector, shallowEqual, useDispatch } from 'react-redux';
import { t } from 'ttag';

import UserMessages from './UserMessages';
import ChangePassword from './ChangePassword';
import ChangeName from './ChangeName';
import ChangeMail from './ChangeMail';
import DeleteAccount from './DeleteAccount';
import SocialSettings from './SocialSettings';
import { logoutUser } from '../store/actions';
import { requestLogOut } from '../store/actions/fetch';

import { numberToString } from '../core/utils';

const AREAS = {
  CHANGE_NAME: ChangeName,
  CHANGE_MAIL: ChangeMail,
  CHANGE_PASSWORD: ChangePassword,
  DELETE_ACCOUNT: DeleteAccount,
  SOCIAL_SETTINGS: SocialSettings,
};

const PixelStatsTooltip = ({ dailyPixels, totalPixels, canvasId }) => {
  const [isVisible, setIsVisible] = useState(false);
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [canvasStats, setCanvasStats] = useState(null);

  useEffect(() => {
    const fetchCanvasStats = async () => {
      try {
        const response = await fetch(`/api/user/${id}/canvas/${canvasId}/stats`);
        if (response.ok) {
          const data = await response.json();
          setCanvasStats(data);
        }
      } catch (error) {
        console.error('Error fetching canvas stats:', error);
      }
    };

    if (isVisible && canvasId) {
      fetchCanvasStats();
    }
  }, [isVisible, canvasId]);

  const handleMouseMove = (e) => {
    setPosition({
      x: e.clientX + 10,
      y: e.clientY + 10,
    });
  };

  return (
    <div
      className="pixel-stats-tooltip"
      onMouseEnter={() => setIsVisible(true)}
      onMouseLeave={() => setIsVisible(false)}
      onMouseMove={handleMouseMove}
    >
      {isVisible && (
        <div
          className="tooltip-content"
          style={{
            position: 'fixed',
            left: `${position.x}px`,
            top: `${position.y}px`,
            zIndex: 1000,
          }}
        >
          <div className="tooltip-row">
            <span className="tooltip-label">{t`Daily Pixels:`}</span>
            <span className="tooltip-value">{numberToString(dailyPixels)}</span>
          </div>
          <div className="tooltip-row">
            <span className="tooltip-label">{t`Total Pixels:`}</span>
            <span className="tooltip-value">{numberToString(totalPixels)}</span>
          </div>
          {canvasStats && (
            <>
              <div className="tooltip-divider" />
              <div className="tooltip-row">
                <span className="tooltip-label">{t`Canvas ${canvasId} Daily:`}</span>
                <span className="tooltip-value">{numberToString(canvasStats.dailyPixels)}</span>
              </div>
              <div className="tooltip-row">
                <span className="tooltip-label">{t`Canvas ${canvasId} Total:`}</span>
                <span className="tooltip-value">{numberToString(canvasStats.totalPixels)}</span>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};

const Stat = ({ text, value, rank, dailyPixels, totalPixels, canvasId }) => (
  <p className="stat-container">
    <span className="stattext">{(rank) ? `${text}: #` : `${text}: `}</span>
    &nbsp;
    <span className="statvalue">
      {numberToString(value)}
      {!rank && <PixelStatsTooltip dailyPixels={dailyPixels} totalPixels={totalPixels} canvasId={canvasId} />}
    </span>
  </p>
);

const UserAreaContent = () => {
  const [area, setArea] = useState('NONE');
  const [profileData, setProfileData] = useState(null);
  const [charCount, setCharCount] = useState(200);
  const [error, setError] = useState(null);
  const [lastChangeTime, setLastChangeTime] = useState(0); // Track last change time

  const dispatch = useDispatch();
  const logout = useCallback(async () => {
    const ret = await requestLogOut();
    if (ret) {
      dispatch(logoutUser());
    }
  }, [dispatch]);

  const mailreg = useSelector((state) => state.user.mailreg);
  const name = useSelector((state) => state.user.name);
  const id = useSelector((state) => state.user.id);
  const stats = useSelector((state) => ({
    totalPixels: state.ranks.totalPixels,
    dailyTotalPixels: state.ranks.dailyTotalPixels,
    ranking: state.ranks.ranking,
    dailyRanking: state.ranks.dailyRanking,
  }), shallowEqual);

  useEffect(() => {
    const fetchProfile = async () => {
      try {
        const response = await fetch(`/api/user/${id}`);
        if (!response.ok) {
          throw new Error('Failed to fetch profile');
        }
        const data = await response.json();
        setProfileData(data);
      } catch (error) {
        setError(error.message);
        console.error('Error fetching profile:', error);
      }
    };

    if (id) {
      fetchProfile();
    }
  }, [id]);

  const handleBioChange = (e) => {
    setCharCount(200 - e.target.value.length);
  };

  const handleBioSubmit = async (e) => {
    e.preventDefault();
    const currentTime = Date.now();
    
    // Check if 5 minutes have passed since the last change
    if (currentTime - lastChangeTime < 5 * 60 * 1000) {
        setError('You can only change your bio every 5 minutes.');
        return;
    }

    const bio = e.target.bioInput.value.trim();
    
    if (!bio) {
      setError('Bio cannot be empty');
      return;
    }

    try {
      const response = await fetch(`/api/user/${id}/bio`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ bio, id }),
      });

      const data = await response.json();
      
      if (response.ok) {
        // Refresh profile data
        const updatedProfile = await fetch(`/api/user/${id}`);
        const profileData = await updatedProfile.json();
        setProfileData(profileData);
        e.target.bioInput.value = '';
        setCharCount(200);
        setError(null);
        // Update last change time
        setLastChangeTime(currentTime);
      } else {
        setError(data.error || 'Failed to update bio');
      }
    } catch (error) {
      setError('Error updating bio');
      console.error('Error:', error);
    }
  };

  const handleAvatarChange = async (e) => {
    e.preventDefault();
    const currentTime = Date.now();
    
    // Check if 5 minutes have passed since the last change
    if (currentTime - lastChangeTime < 5 * 60 * 1000) {
        setError('You can only change your avatar every 5 minutes.');
        return;
    }

    const file = e.target.avatarInput.files[0];
    if (!file) {
        setError('Please select a file');
        return;
    }

    // Check file size
    if (file.size > 1024 * 1024) {
        setError('File size must be less than 1MB');
        return;
    }

    // Check file type
    const allowedTypes = ['image/jpeg', 'image/png', 'image/gif'];
    if (!allowedTypes.includes(file.type)) {
        setError('Only JPG, PNG, and GIF files are allowed');
        return;
    }

    // Check image dimensions before upload
    const img = new Image();
    img.src = URL.createObjectURL(file);
    await new Promise((resolve) => {
        img.onload = () => {
            URL.revokeObjectURL(img.src);
            if (img.width > 512 || img.height > 512) {
                setError('Image will be resized to maximum 512x512');
            }
            resolve();
        };
    });

    const formData = new FormData();
    formData.append('avatar', file);
    formData.append('id', id);

    try {
        const response = await fetch(`/api/user/${id}/avatar`, {
            method: 'POST',
            body: formData,
        });
        
        const data = await response.json();
        
        if (response.ok) {
            // Refresh profile data
            const updatedProfile = await fetch(`/api/user/${id}`);
            const profileData = await updatedProfile.json();
            setProfileData(profileData);
            setError(null);
            // Clear the file input
            e.target.reset();
            // Update last change time
            setLastChangeTime(currentTime);
        } else {
            setError(data.error || 'Failed to update avatar');
        }
    } catch (error) {
        setError('Error updating avatar');
        console.error('Error:', error);
    }
  };

  const Area = AREAS[area];

  return (
    <div className="content">
      <UserMessages />
      {error && (
        <div className="error-message">
          {error}
        </div>
      )}
      {profileData && (
        <div className="user-profile">
          <div className="avatar-container">
            <img 
              src={profileData.avatar ? `/public/avatars/${profileData.avatar}` : '/public/avatars/default-avatar.png'} 
              alt="User Avatar" 
              className="avatar"
            />
            <form onSubmit={handleAvatarChange} className="file-input-container">
              <input 
                type="file" 
                id="avatarInput" 
                accept=".jpg,.jpeg,.png,.gif"
              />
              <p className="upload-info">
                Allowed: .jpg, .png, .gif (max 1MB, will be resized to max 512x512)
              </p>
              <button type="submit">Update Avatar</button>
            </form>
          </div>
          <img 
            src={`https://pixmap.fun/cf/${profileData.flag}.gif`} 
            alt={`${profileData.flag} flag`} 
            className="flag"
          />
          <div className="profile-info">
            <div className="info-row">
              <span className="label">ID:</span>
              <span className="value">{profileData.id}</span>
            </div>
            <div className="info-row">
              <span className="label">Name:</span>
              <span className="value">{profileData.name}</span>
            </div>
            <div className="info-row">
              <span className="label">Last Login:</span>
              <span className="value">
                {new Date(profileData.lastLogIn).toLocaleString()}
              </span>
            </div>
            <div className="info-row">
              <span className="label">Bio:</span>
              <span className="value">{profileData.bio || 'No bio yet...'}</span>
            </div>
          </div>
          <form onSubmit={handleBioSubmit} className="bio-form">
            <textarea 
              id="bioInput" 
              placeholder="Update your bio..." 
              maxLength="200"
              onChange={handleBioChange}
              className="bio-input"
              defaultValue={profileData.bio || ''}
            />
            <div className={`char-counter ${charCount < 20 ? 'warning' : ''}`}>
              {charCount} characters remaining
            </div>
            <button type="submit" className="submit-button">
              Change Bio
            </button>
          </form>
        </div>
      )}
      <Stat
        text={t`Today Placed Pixels`}
        value={stats.dailyTotalPixels}
        dailyPixels={stats.dailyTotalPixels}
        totalPixels={stats.totalPixels}
      />
      <Stat
        text={t`Daily Rank`}
        value={stats.dailyRanking}
        rank
      />
      <Stat
        text={t`Placed Pixels`}
        value={stats.totalPixels}
        dailyPixels={stats.dailyTotalPixels}
        totalPixels={stats.totalPixels}
      />
      <Stat
        text={t`Total Rank`}
        value={stats.ranking}
        rank
      />
      <div>
        <p>{t`Your name is: ${name}`}</p>(
        <span
          role="button"
          tabIndex={-1}
          className="modallink"
          onClick={logout}
        > {t`Log out`}</span>
        <span className="hdivider" />
        <span
          role="button"
          tabIndex={-1}
          className="modallink"
          onClick={() => setArea('CHANGE_NAME')}
        > {t`Change Username`}</span>
        <span className="hdivider" />
        {(mailreg)
          && (
          <React.Fragment key="mc">
            <span
              role="button"
              tabIndex={-1}
              className="modallink"
              onClick={() => setArea('CHANGE_MAIL')}
            > {t`Change Mail`}</span>
            <span className="hdivider" />
          </React.Fragment>
          )}
        <span
          role="button"
          tabIndex={-1}
          className="modallink"
          onClick={() => setArea('CHANGE_PASSWORD')}
        > {t`Change Password`}</span>
        <span className="hdivider" />
        <span
          role="button"
          tabIndex={-1}
          className="modallink"
          onClick={() => setArea('DELETE_ACCOUNT')}
        > {t`Delete Account`}</span> )
        <br />(
        <span
          role="button"
          tabIndex={-1}
          className="modallink"
          onClick={() => setArea('SOCIAL_SETTINGS')}
        > {t`Social Settings`}</span> )
      </div>
      {(Area) && <Area done={() => setArea(null)} />}
    </div>
  );
};

export default React.memo(UserAreaContent);
