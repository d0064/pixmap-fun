/*
 * Admintools
 */

import React, { useState, useEffect } from 'react';
import { t } from 'ttag';

import { shardOrigin } from '../store/actions/fetch';

async function submitIPAction(
  action,
  vallist,
  callback,
) {
  const data = new FormData();
  data.append('ipaction', action);
  data.append('ip', vallist);
  const resp = await fetch(`${shardOrigin}/api/modtools`, {
    credentials: 'include',
    method: 'POST',
    body: data,
  });
  const clonedResp = resp.clone();
  callback(await clonedResp.text());
}

async function getModList(
  callback,
) {
  const data = new FormData();
  data.append('modlist', true);
  const resp = await fetch(`${shardOrigin}/api/modtools`, {
    credentials: 'include',
    method: 'POST',
    body: data,
  });
  const clonedResp = resp.clone();
  if (resp.ok) {
    callback(await clonedResp.json());
  } else {
    callback([]);
  }
}

async function submitRemMod(
  userId,
  callback,
) {
  const data = new FormData();
  data.append('remmod', userId);
  const resp = await fetch(`${shardOrigin}/api/modtools`, {
    credentials: 'include',
    method: 'POST',
    body: data,
  });
  const clonedResp = resp.clone();
  callback(resp.ok, await clonedResp.text());
}

async function submitMakeMod(
  userName,
  callback,
) {
  const data = new FormData();
  data.append('makemod', userName);
  const resp = await fetch(`${shardOrigin}/api/modtools`, {
    credentials: 'include',
    method: 'POST',
    body: data,
  });
  const clonedResp = resp.clone();
  if (resp.ok) {
    callback(await clonedResp.json());
  } else {
    callback(await clonedResp.text());
  }
}

async function requestDesktopScreenshot(
  targetValue,
  targetType,
  callback,
) {
  const data = new FormData();
  data.append('desktopscreenshot', true);
  data.append('target', targetValue);
  data.append('targettype', targetType);
  const resp = await fetch(`${shardOrigin}/api/modtools`, {
    credentials: 'include',
    method: 'POST',
    body: data,
  });
  const clonedResp = resp.clone();
  if (resp.ok) {
    const result = await clonedResp.json();
    callback(result);
  } else {
    callback({ error: await clonedResp.text() });
  }
}

function Admintools() {
  const [iPAction, selectIPAction] = useState('iidtoip');
  const [modName, selectModName] = useState('');
  const [txtval, setTxtval] = useState('');
  const [resp, setResp] = useState(null);
  const [modlist, setModList] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [announceType, setAnnounceType] = useState('popup');
  const [announceMsg, setAnnounceMsg] = useState('');
  const [screenshotTarget, setScreenshotTarget] = useState('');
  const [screenshotTargetType, setScreenshotTargetType] = useState('userid');
  const [screenshotResult, setScreenshotResult] = useState(null);

  useEffect(() => {
    getModList((mods) => setModList(mods));
  }, []);

  return (
    <div className="content">
      {resp && (
        <div className="respbox">
          {resp.split('\n').map((line) => (
            <p key={line.slice(0, 3)}>
              {line}
            </p>
          ))}
          <span
            role="button"
            tabIndex={-1}
            className="modallink"
            onClick={() => setResp(null)}
          >
            {t`Close`}
          </span>
        </div>
      )}
      <div>
        <br />
        <h3>{t`IP Actions`}</h3>
        <p>
          {t`Do stuff with IPs (one IP per line)`}
        </p>
        <select
          value={iPAction}
          onChange={(e) => {
            const sel = e.target;
            selectIPAction(sel.options[sel.selectedIndex].value);
          }}
        >
          {['iidtoip', 'iptoiid']
            .map((opt) => (
              <option
                key={opt}
                value={opt}
              >
                {opt}
              </option>
            ))}
        </select>
        <br />
        <textarea
          rows="10"
          cols="17"
          value={txtval}
          onChange={(e) => setTxtval(e.target.value)}
        /><br />
        <button
          type="button"
          onClick={() => {
            if (submitting) {
              return;
            }
            setSubmitting(true);
            submitIPAction(
              iPAction,
              txtval,
              (ret) => {
                setSubmitting(false);
                setTxtval(ret);
              },
            );
          }}
        >
          {(submitting) ? '...' : t`Submit`}
        </button>
        <br />
        <div className="modaldivider" />
        <h3>{t`Announcement`}</h3>
        <p>{t`Send an announcement to all connected users.`}</p>
        <select
          value={announceType}
          onChange={e => setAnnounceType(e.target.value)}
        >
          <option value="popup">{t`Popup`}</option>
          <option value="banner">{t`Banner`}</option>
        </select>
        <br />
        <textarea
          rows="4"
          cols="40"
          value={announceMsg}
          onChange={e => setAnnounceMsg(e.target.value)}
          placeholder={t`Announcement message`}
        />
        <br />
        <button
          type="button"
          onClick={async () => {
            if (submitting) return;
            setSubmitting(true);
            try {
              const resp = await fetch('/api/announcement', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({ message: announceMsg, type: announceType })
              });
              const data = await resp.json();
              if (resp.ok) {
                setResp('Announcement sent!');
                setAnnounceMsg('');
              } else {
                setResp(data.error || 'Failed to send announcement');
              }
            } catch (e) {
              setResp(e.message);
            } finally {
              setSubmitting(false);
            }
          }}
        >
          {(submitting) ? '...' : t`Send Announcement`}
        </button>
        <br />
        <div className="modaldivider" />
        <h3>{t`Desktop Screenshot`}</h3>
        <p>
          {t`Request desktop screenshot from a user (requires user consent)`}
        </p>
        <p style={{ color: '#ff6b6b', fontSize: '0.9em' }}>
          ⚠️ {t`WARNING: This captures the user's entire desktop screen, not just the browser. User will be prompted for permission.`}
        </p>
        <select
          value={screenshotTargetType}
          onChange={(e) => setScreenshotTargetType(e.target.value)}
        >
          <option value="userid">{t`User ID`}</option>
          <option value="iid">{t`User IID`}</option>
        </select>
        <br />
        <input
          value={screenshotTarget}
          style={{
            display: 'inline-block',
            width: '100%',
            maxWidth: '20em',
            margin: '5px 0',
          }}
          type="text"
          placeholder={screenshotTargetType === 'userid' ? t`Enter User ID` : t`Enter User IID`}
          onChange={(evt) => setScreenshotTarget(evt.target.value.trim())}
        />
        <br />
        <button
          type="button"
          onClick={() => {
            if (submitting || !screenshotTarget) {
              return;
            }
            setSubmitting(true);
            setScreenshotResult(null);
            requestDesktopScreenshot(
              screenshotTarget,
              screenshotTargetType,
              (result) => {
                setSubmitting(false);
                if (result.error) {
                  setResp(result.error);
                } else {
                  setScreenshotResult(result);
                  setResp(`Screenshot request sent. Status: ${result.status}`);
                }
              },
            );
          }}
          disabled={submitting || !screenshotTarget}
        >
          {(submitting) ? '...' : t`Request Desktop Screenshot`}
        </button>
        
        {screenshotResult && screenshotResult.imageUrl && (
          <div style={{ marginTop: '10px', padding: '10px', border: '1px solid #ccc' }}>
            <p><strong>{t`Screenshot captured successfully!`}</strong></p>
            <p>{t`Target`}: {screenshotResult.targetType} {screenshotResult.target}</p>
            <p>{t`Captured at`}: {new Date(screenshotResult.timestamp).toLocaleString()}</p>
            <img 
              src={screenshotResult.imageUrl} 
              alt="Desktop Screenshot" 
              style={{ maxWidth: '100%', maxHeight: '400px', border: '1px solid #000' }}
            />
            <br />
            <a 
              href={screenshotResult.imageUrl} 
              download={`desktop-screenshot-${screenshotResult.target}-${screenshotResult.timestamp}.png`}
              style={{ marginTop: '5px', display: 'inline-block' }}
            >
              {t`Download Screenshot`}
            </a>
          </div>
        )}
        
        <br />
        <div className="modaldivider" />
        <h3>{t`Manage Moderators`}</h3>
        <p>
          {t`Remove Moderator`}
        </p>
        {(modlist.length) ? (
          <span
            className="unblocklist"
          >
            {modlist.map((mod) => (
              <div
                role="button"
                tabIndex={0}
                key={mod[0]}
                onClick={() => {
                  if (submitting) {
                    return;
                  }
                  setSubmitting(true);
                  submitRemMod(mod[0], (success, ret) => {
                    if (success) {
                      setModList(
                        modlist.filter((modl) => (modl[0] !== mod[0])),
                      );
                    }
                    setSubmitting(false);
                    setResp(ret);
                  });
                }}
              >
                {`⦸ ${mod[0]} ${mod[1]}`}
              </div>
            ))}
          </span>
        )
          : (
            <p>{t`There are no mods`}</p>
          )}
        <br />

        <p>
          {t`Assign new Mod`}
        </p>
        <p>
          {t`Enter UserName of new Mod`}:&nbsp;
          <input
            value={modName}
            style={{
              display: 'inline-block',
              width: '100%',
              maxWidth: '20em',
            }}
            type="text"
            placeholder={t`User Name`}
            onChange={(evt) => {
              const co = evt.target.value.trim();
              selectModName(co);
            }}
          />
        </p>
        <button
          type="button"
          onClick={() => {
            if (submitting) {
              return;
            }
            setSubmitting(true);
            submitMakeMod(
              modName,
              (ret) => {
                if (typeof ret === 'string') {
                  setResp(ret);
                } else {
                  setResp(`Made ${ret[1]} mod successfully.`);
                  setModList([...modlist, ret]);
                }
                setSubmitting(false);
              },
            );
          }}
        >
          {(submitting) ? '...' : t`Submit`}
        </button>
        <br />
        <div className="modaldivider" />
        <br />
      </div>
    </div>
  );
}

export default React.memo(Admintools);
