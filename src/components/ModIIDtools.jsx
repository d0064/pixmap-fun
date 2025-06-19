/*
 * Admintools
 */

import React, { useState } from 'react';
import { t } from 'ttag';

import { parseInterval } from '../core/utils';
import { shardOrigin } from '../store/actions/fetch';

async function submitIIDAction(
  action,
  iid,
  reason,
  duration,
  callback,
) {
  let time = parseInterval(duration);
  if (time === 0 && duration !== '0') {
    callback(t`You must enter a duration`);
    return;
  }
  if (!iid) {
    callback(t`You must enter an IID`);
    return;
  }
  if (time > 0) {
    time += Date.now();
  }
  const data = new FormData();
  data.append('iidaction', action);
  data.append('reason', reason);
  data.append('time', time);
  data.append('iid', iid);
  const resp = await fetch(`${shardOrigin}/api/modtools`, {
    credentials: 'include',
    method: 'POST',
    body: data,
  });
  callback(await resp.text());
}

async function fetchUserFlags(userId) {
  const data = new URLSearchParams();
  data.append('getflags', 'true');
  data.append('userId', String(userId));
  const resp = await fetch(`${shardOrigin}/api/modtools`, {
    credentials: 'include',
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: data.toString(),
  });
  if (!resp.ok) {
    const text = await resp.text();
    throw new Error(`Server responded with ${resp.status}: ${text}`);
  }
  const json = await resp.json();
  return json.flags || [];
}

function ModIIDtools() {
  const [iIDAction, selectIIDAction] = useState('givecaptcha');
  const [iid, selectIid] = useState('');
  const [reason, setReason] = useState('');
  const [duration, setDuration] = useState('1d');
  const [resp, setResp] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [flagUserId, setFlagUserId] = useState('');
  const [flags, setFlags] = useState([]);
  const [flagError, setFlagError] = useState('');
  const [fetchingFlags, setFetchingFlags] = useState(false);

  const handleFetchFlags = async () => {
    setFlagError('');
    setFlags([]);
    const parsed = parseInt(flagUserId, 10);
    if (Number.isNaN(parsed)) {
      setFlagError(t`Invalid user ID`);
      return;
    }
    setFetchingFlags(true);
    try {
      const result = await fetchUserFlags(parsed);
      setFlags(result);
    } catch (err) {
      console.error(err);
      setFlagError(t`Error fetching flags` + `: ${err.message}`);
    } finally {
      setFetchingFlags(false);
    }
  };

  const actions = [
    'status', 'givecaptcha', 'ban', 'unban',
    'banid', 'unbanid', 'whitelist', 'unwhitelist',
    'flagById',
  ];

  return (
    <div style={{ textAlign: 'center', padding: '0 5%' }}>
      <h3>{t`IID Actions`}</h3>
      <select
        value={iIDAction}
        onChange={(e) => selectIIDAction(e.target.value)}
      >
        {actions.map((opt) => (
          <option key={opt} value={opt}>
            {opt}
          </option>
        ))}
      </select>

      {iIDAction === 'flagById' ? (
        <div style={{ marginTop: '1em' }}>
          <p>{t`Enter User ID to view flags:`}</p>
          <input
            value={flagUserId}
            placeholder="35"
            onChange={(e) => setFlagUserId(e.target.value.trim())}
            style={{ width: '100%', maxWidth: '10em', display: 'inline-block' }}
          />
          <button
            type="button"
            onClick={handleFetchFlags}
            disabled={fetchingFlags}
            style={{ marginLeft: '0.5em' }}
          >
            {fetchingFlags ? '...' : t`Fetch Flags`}
          </button>
          {flagError && <p style={{ color: 'red' }}>{flagError}</p>}
          {flags.length > 0 && (
            <div style={{ marginTop: '1em' }}>
              {flags.map((code) => {
                const c = code.toLowerCase();
                return (
                  <img
                    key={c}
                    src={`cf/${c}.gif`}
                    alt={c}
                    style={{ width: '32px', margin: '0 4px' }}
                    onError={(e) => { e.currentTarget.style.display = 'none'; }}
                  />
                );
              })}
            </div>
          )}
          {flags.length === 0 && !fetchingFlags && flagUserId && !flagError && (
            <p>{t`No flags found for this user`}</p>
          )}
        </div>
      ) : (
        <>
          {(iIDAction === 'ban' || iIDAction === 'banid') && (
            <>
              <p>{t`Reason`}</p>
              <input
                maxLength={200}
                style={{ width: '100%' }}
                value={reason}
                placeholder={t`Enter Reason`}
                onChange={(e) => setReason(e.target.value)}
              />
              <p>
                {t`Duration`}: <input
                  style={{ width: '100%', maxWidth: '7em', display: 'inline-block' }}
                  value={duration}
                  placeholder="1d"
                  onChange={(e) => setDuration(e.target.value.trim())}
                />
                {t`(0 = infinite)`}
              </p>
            </>
          )}
          <p>
            {(iIDAction === 'banid' || iIDAction === 'unbanid')
              ? `${t`User ID`}: `
              : (iIDAction === 'unban'
                ? `${t`Unban IID`}: `
                : `${t`IID`}: `)
            }
            <input
              value={iid}
              style={{ width: '100%', maxWidth: '10em', display: 'inline-block' }}
              type="text"
              placeholder={(iIDAction === 'banid' || iIDAction === 'unbanid')
                ? 'User ID' : 'xxxx-xxxxx-xxxx'}
              onChange={(e) => selectIid(e.target.value.trim())}
            />
            <button
              type="button"
              onClick={() => {
                if (submitting) return;
                setSubmitting(true);
                submitIIDAction(
                  iIDAction,
                  iid,
                  reason,
                  duration,
                  (ret) => { setSubmitting(false); setResp(ret); }
                );
              }}
            >
              {submitting ? '...' : t`Submit`}
            </button>
          </p>
          <textarea
            style={{ width: '100%' }}
            rows={resp ? resp.split('\n').length : 10}
            value={resp}
            readOnly
          />
        </>
      )}

    </div>
  );
}

export default React.memo(ModIIDtools);
