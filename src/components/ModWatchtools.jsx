/*
 * ModWatchtools
 * Tools to check who placed what where
 */

import React, { useState, useEffect, useRef } from 'react';
import { useSelector, shallowEqual } from 'react-redux';
import { t } from 'ttag';

import copyTextToClipboard from '../utils/clipboard';
import { parseInterval, coordsFromString } from '../core/utils';
import { shardOrigin } from '../store/actions/fetch';

const keepState = {
  tlcoords: '',
  brcoords: '',
  interval: '15m',
  iid: '',
};

/*
 * sorting function for array sort
 */
function compare(a, b, asc) {
  if (typeof a === 'string' && typeof b === 'string') {
    let ret = a.localeCompare(b);
    if (asc) ret *= -1;
    return ret;
  }
  if (!a || a === 'N/A') a = 0;
  if (!b || b === 'N/A') b = 0;
  if (a < b) return (asc) ? -1 : 1;
  if (a > b) return (asc) ? 1 : -1;
  return 0;
}

async function submitWatchAction(
  action,
  canvas,
  tlcoords,
  brcoords,
  interval,
  iid,
  callback,
) {
  let time = parseInterval(interval);
  if (!time) {
    callback({ info: t`Interval is invalid` });
    return;
  }
  time = Date.now() - time;
  const data = new FormData();
  data.append('watchaction', action);
  data.append('canvasid', canvas);
  data.append('ulcoor', tlcoords);
  data.append('brcoor', brcoords);
  data.append('time', time);
  data.append('iid', iid);
  try {
    const resp = await fetch(`${shardOrigin}/api/modtools`, {
      credentials: 'include',
      method: 'POST',
      body: data,
    });
    let ret;
    try {
      ret = await resp.json();
    } catch {
      throw new Error(await resp.text());
    }
    callback(await ret);
  } catch (err) {
    callback({
      info: `Error: ${err.message}`,
    });
  }
}

function ModWatchtools() {
  const [selectedCanvas, selectCanvas] = useState(0);
  const [sortAsc, setSortAsc] = useState(true);
  const [sortBy, setSortBy] = useState(0);
  const [table, setTable] = useState({});
  const [resp, setResp] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [proxyQuality, setProxyQuality] = useState(null);

  const [
    canvasId,
    canvases,
  ] = useSelector((state) => [
    state.canvas.canvasId,
    state.canvas.canvases,
  ], shallowEqual);

  useEffect(() => {
    selectCanvas(canvasId);
  }, [canvasId]);

  const {
    columns, types, rows, ts,
  } = table;
  const cidColumn = (types) ? (types.indexOf('cid')) : -1;

  const handleProxyQualityCheck = async (ip) => {
    setSubmitting(true);
    try {
      const data = new FormData();
      data.append('proxyquality', true);
      data.append('ip', ip);
      const resp = await fetch(`${shardOrigin}/api/modtools`, {
        credentials: 'include',
        method: 'POST',
        body: data,
      });
      const result = await resp.json();
      setProxyQuality(result);
    } catch (err) {
      setResp(`Error: ${err.message}`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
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
        {proxyQuality && (
          <div className="respbox">
            <h3>Proxy Quality Results</h3>
            <p>Overall Score:</p>
            <p>{proxyQuality.overall.toFixed(1)}% confidence <b>not</b> a proxy</p>
            <p>Providers Checked: {proxyQuality.providers}</p>
            <p>ProxyCheck.io: {proxyQuality.proxycheck.proxy === 'yes' ? 'Proxy' : 'Clean'} ({proxyQuality.proxycheck.type})</p>
            <p>IP-API.com: {proxyQuality.ip_api.status === 'success' ? (proxyQuality.ip_api.proxy ? 'Proxy' : 'Clean') : 'Failed'}</p>
            <p>IP-API.co: {proxyQuality.ipapi.proxy ? 'Proxy' : 'Clean'}</p>
            <span
              role="button"
              tabIndex={-1}
              className="modallink"
              onClick={() => setProxyQuality(null)}
            >
              {t`Close`}
            </span>
          </div>
        )}
        <p>{t`Check who placed in an area`}</p>
        <p>{t`Canvas`}:&nbsp;
          <select
            value={selectedCanvas}
            onChange={(e) => {
              const sel = e.target;
              selectCanvas(sel.options[sel.selectedIndex].value);
            }}
          >
            {Object.keys(canvases)
              .filter((c) => !canvases[c].v)
              .map((canvas) => (
                <option
                  key={canvas}
                  value={canvas}
                >
                  {canvases[canvas].title}
                </option>
              ))}
          </select>
          {` ${t`Interval`}: `}
          <input
            defaultValue={keepState.interval}
            style={{
              display: 'inline-block',
              width: '100%',
              maxWidth: '5em',
            }}
            type="text"
            placeholder="15m"
            onChange={(evt) => {
              const newInterval = evt.target.value.trim();
              keepState.interval = newInterval;
            }}
          />
          {` ${t`IID (optional)`}: `}
          <input
            defaultValue={keepState.iid}
            style={{
              display: 'inline-block',
              width: '100%',
              maxWidth: '10em',
            }}
            type="text"
            placeholder="xxxx-xxxxx-xxxx"
            onChange={(evt) => {
              const newIid = evt.target.value.trim();
              keepState.iid = newIid;
            }}
          />
        </p>
        <p>
          {t`Top-left corner`}:&nbsp;
          <input
            defaultValue={keepState.tlcoords}
            style={{
              display: 'inline-block',
              width: '100%',
              maxWidth: '15em',
            }}
            type="text"
            placeholder="X_Y or URL"
            onChange={(evt) => {
              let co = evt.target.value.trim();
              co = coordsFromString(co);
              if (co) {
                co = co.join('_');
                evt.target.value = co;
              }
              keepState.tlcoords = co;
            }}
          />
        </p>
        <p>
          {t`Bottom-right corner`}:&nbsp;
          <input
            defaultValue={keepState.brcoords}
            style={{
              display: 'inline-block',
              width: '100%',
              maxWidth: '15em',
            }}
            type="text"
            placeholder="X_Y or URL"
            onChange={(evt) => {
              let co = evt.target.value.trim();
              co = coordsFromString(co);
              if (co) {
                co = co.join('_');
                evt.target.value = co;
              }
              keepState.brcoords = co;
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
            submitWatchAction(
              'all',
              selectedCanvas,
              keepState.tlcoords,
              keepState.brcoords,
              keepState.interval,
              keepState.iid,
              (ret) => {
                setSubmitting(false);
                setResp(ret.info);
                if (ret.rows) {
                  setSortBy(0);
                  setTable({
                    columns: ret.columns,
                    types: ret.types,
                    rows: ret.rows,
                    ts: Date.now(),
                  });
                }
              },
            );
          }}
        >
          {(submitting) ? '...' : t`Get Pixels`}
        </button>
        <button
          type="button"
          onClick={() => {
            if (submitting) {
              return;
            }
            setSubmitting(true);
            submitWatchAction(
              'summary',
              selectedCanvas,
              keepState.tlcoords,
              keepState.brcoords,
              keepState.interval,
              keepState.iid,
              (ret) => {
                setSubmitting(false);
                setResp(ret.info);
                if (ret.rows) {
                  setSortBy(0);
                  setTable({
                    columns: ret.columns,
                    types: ret.types,
                    rows: ret.rows,
                    ts: Date.now(),
                  });
                }
              },
            );
          }}
        >
          {(submitting) ? '...' : t`Get Users`}
        </button>
      </div>
    <PixelVisualiser canvasId={selectedCanvas} canvases={canvases} />
      <br />
      {(rows && columns && types) && (
        <React.Fragment key={ts}>
          <div className="modaldivider" />
          <table style={{ fontSize: 11 }}>
            <thead>
              <tr>
                {columns.slice(1).map((col, ind) => (
                  <th
                    key={col}
                    style={
                      (sortBy - 1 === ind) ? {
                        cursor: 'pointer',
                        fontWeight: 'normal',
                      } : {
                        cursor: 'pointer',
                      }
                    }
                    onClick={() => {
                      if (sortBy - 1 === ind) {
                        setSortAsc(!sortAsc);
                      } else {
                        setSortBy(ind + 1);
                      }
                    }}
                  >{col}</th>
                ))}
              </tr>
            </thead>
            <tbody style={{ userSelect: 'text' }}>
              {rows.sort((a, b) => compare(a[sortBy], b[sortBy], sortAsc))
                .map((row) => (
                  <tr key={row[0]}>
                    {row.slice(1).map((val, ind) => {
                      const type = types[ind + 1];
                      if (val === null) {
                        return (<td key={type}>N/A</td>);
                      }
                      switch (type) {
                        case 'ts': {
                          const date = new Date(val);
                          const hours = date.getHours();
                          const minutes = `0${date.getMinutes()}`.slice(-2);
                          const seconds = `0${date.getSeconds()}`.slice(-2);
                          const ms = `00${date.getMilliseconds()}`.slice(-3);
                          return (
                            <td key={type} title={date.toLocaleDateString()}>
                              {`${hours}:${minutes}:${seconds}.${ms}`}
                            </td>
                          );
                        }
                        case 'clr': {
                          const cid = (cidColumn > 0)
                            ? row[cidColumn] : selectedCanvas;
                          const rgb = canvases[cid]
                          && canvases[cid].colors
                          && canvases[cid].colors[val];
                          if (!rgb) {
                            return (<td key={type}>{val}</td>);
                          }
                          const color = `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
                          return (
                            <td
                              key={type}
                              style={{ backgroundColor: color }}
                            >{val}</td>
                          );
                        }
                        case 'coord': {
                          const cid = (cidColumn > 0)
                            ? row[cidColumn] : selectedCanvas;
                          const ident = canvases[cid] && canvases[cid].ident;
                          const coords = `./#${ident},${val},47`;
                          return (
                            <td key={type}>
                              <a href={coords}>{val}</a>
                            </td>
                          );
                        }
                        case 'flag': {
                          const flag = val.toLowerCase();
                          return (
                            <td key={type} title={val}><img
                              style={{
                                height: '1em',
                                imageRendering: 'crisp-edges',
                              }}
                              alt={val}
                              src={`/cf/${flag}.gif`}
                            /></td>
                          );
                        }
                        case 'cid': {
                          const ident = canvases?.ident;
                          return (<td key={type}>{ident}</td>);
                        }
                        case 'cidr': {
                          return (
                            <td key={type}>
                              <span
                                role="button"
                                tabIndex={-1}
                                style={{
                                  cursor: 'pointer',
                                  whiteSpace: 'initial',
                                }}
                                title={t`Copy to Clipboard`}
                                onClick={() => copyTextToClipboard(
                                  val.slice(0, val.indexOf('/')),
                                )}
                              >{val}</span>
                              <button
                                type="button"
                                onClick={() => handleProxyQualityCheck(val.slice(0, val.indexOf('/')))}
                                style={{ marginLeft: '5px' }}
                              >
                                {t`Check Proxy`}
                              </button>
                            </td>
                          );
                        }
                        case 'uuid': {
                          return (
                            <td key={type}>
                              <span
                                role="button"
                                tabIndex={-1}
                                style={{
                                  cursor: 'pointer',
                                  whiteSpace: 'initial',
                                }}
                                title={t`Copy to Clipboard`}
                                onClick={() => copyTextToClipboard(val)}
                              >{val}</span>
                            </td>
                          );
                        }
                        case 'user': {
                          const seperator = val.lastIndexOf(',');
                          if (seperator === -1) {
                            return (<td key={type}><span>{val}</span></td>);
                          }
                          return (
                            <td key={type}>
                              <span>
                                {val.slice(0, seperator)} ({val.slice(seperator + 1)})
                              </span>
                            </td>
                          );
                        }
                        default: {
                          return (<td key={type}>{val}</td>);
                        }
                      }
                    })}
                  </tr>
                ))}
            </tbody>
          </table>
        </React.Fragment>
      )}
    </>
  );
}

// possible types:
// 'coord', 'clr', 'ts', 'user', 'uuid', 'string', 'number', 'flag', 'cid'




function PixelVisualiser({ canvasId, canvases }) {
  const [iid, setIid] = useState('');
  const [tl, setTl] = useState('');
  const [br, setBr] = useState('');
  const [since, setSince] = useState('1d');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [frames, setFrames] = useState([]);
  const [params, setParams] = useState(null);
  const [currentFrame, setCurrentFrame] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);

  const canvasRef = useRef(null);
  const lineToggleRef = useRef(null);
  const playRef = useRef(null);

  const parseCoord = str => {
    const nums = str.match(/-?\d+/g);
    if (!nums || nums.length < 2) throw new Error('Invalid coordinate format: ' + str);
    return [parseInt(nums[0], 10), parseInt(nums[1], 10)];
  };

  // draw a single frame index
  const drawFrame = idx => {
    if (!canvasRef.current || !params || frames.length === 0) return;
    try {
      const ctx = canvasRef.current.getContext('2d');
      if (!ctx) return;
      ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
      const showLines = lineToggleRef.current?.checked;
      for (let i = 0; i <= idx && i < frames.length; i++) {
        const f = frames[i];
        if (!f?.col || f.x == null || f.y == null || f.scale == null) continue;
        // draw pixel
        ctx.fillStyle = `rgb(${f.col[0]},${f.col[1]},${f.col[2]})`;
        ctx.fillRect(f.x, f.y, f.scale, f.scale);
        // draw line
        if (showLines && i > 0) {
          const p = frames[i - 1];
          if (!p?.x || !p?.y || p.scale == null) continue;
          ctx.strokeStyle = 'red'; ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(p.x + p.scale / 2, p.y + p.scale / 2);
          ctx.lineTo(f.x + f.scale / 2, f.y + f.scale / 2);
          ctx.stroke();
        }
      }
    } catch (err) {
      console.error('drawFrame error:', err);
    }
  };
    if (!canvasRef.current || !params || idx < 0 || idx >= frames.length) return;
    const ctx = canvasRef.current.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    const showLines = lineToggleRef.current?.checked;
    for (let i = 0; i <= idx; i++) {
      const f = frames[i];
      if (!f) continue;
      ctx.fillStyle = `rgb(${f.col[0]},${f.col[1]},${f.col[2]})`;
      ctx.fillRect(f.x, f.y, f.scale, f.scale);
      if (showLines && i > 0) {
        const p = frames[i - 1];
        if (p) {
          ctx.strokeStyle = 'red'; ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(p.x + p.scale / 2, p.y + p.scale / 2);
          ctx.lineTo(f.x + f.scale / 2, f.y + f.scale / 2);
          ctx.stroke();
        }
      }
    }
  };

  // handle fetch and setup
  const handleVisualise = async () => {
    setSubmitting(true);
    setError('');
    clearTimeout(playRef.current);
    setIsPlaying(false);
    try {
      const offset = parseInterval(since);
      if (!offset) throw new Error('Invalid time format');

      const [x1i, y1i] = parseCoord(tl);
      const [x2i, y2i] = parseCoord(br);
      const [x1, x2] = x1i < x2i ? [x1i, x2i] : [x2i, x1i];
      const [y1, y2] = y1i < y2i ? [y1i, y2i] : [y2i, y1i];
      const form = new FormData();
      form.append('watchaction', 'all');
      form.append('canvasid', canvasId);
      form.append('ulcoor', `${x1}_${y1}`);
      form.append('brcoor', `${x2}_${y2}`);
      form.append('time', String(Date.now() - offset));
      form.append('iid', iid);

      const res = await fetch(`${shardOrigin}/api/modtools`, { method: 'POST', credentials: 'include', body: form });
      const data = await res.json();
      const rows = Array.isArray(data) ? data : data.rows;
      if (!rows?.length) throw new Error('No pixels returned');

      rows.sort((a, b) => a[3] - b[3]);
      const coords = rows.map(r => r[1].split(',').map(Number));
      const xs = coords.map(c => c[0]), ys = coords.map(c => c[1]);
      const minX = Math.min(...xs), minY = Math.min(...ys);
      const buf = 10;
      const scale = 4;
      const gx1 = minX - buf;
      const gy1 = minY - buf;

      const widthPx = Math.max(...xs) - gx1 + buf + 1;
      const heightPx = Math.max(...ys) - gy1 + buf + 1;
      const canvas = canvasRef.current;
      canvas.width = widthPx * scale;
      canvas.height = heightPx * scale;

      const startTime = rows[0][3];
      const colors = canvases[canvasId]?.colors || [];
      const newFrames = rows.map(r => {
        const [x, y] = r[1].split(',').map(Number);
        return { x: (x - gx1) * scale, y: (y - gy1) * scale, col: colors[r[2]] || [0, 0, 0], delay: Math.max(1, Math.floor((r[3] - startTime) / 50)), scale };
      });

      setParams({ scale });
      setFrames(newFrames);
      setCurrentFrame(0);
      setTimeout(() => setIsPlaying(true), 0);
    } catch (e) {
      setError(e.message || 'Unknown error');
    } finally {
      setSubmitting(false);
    }
  };

  // autoplay effect
  useEffect(() => {
    if (!isPlaying || !frames.length) return;
    const animate = idx => {
      drawFrame(idx);
      setCurrentFrame(idx);
      if (idx < frames.length - 1) {
        playRef.current = setTimeout(() => animate(idx + 1), frames[idx].delay);
      }
    };
    animate(0);
    return () => clearTimeout(playRef.current);
  }, [isPlaying, frames]);

  // redraw when currentFrame changes via slider
  useEffect(() => {
    if (!isPlaying) drawFrame(currentFrame);
  }, [currentFrame]);

  return (
    <div className="content">
      <hr />
      <p><strong>{t`Visualise pixels in an area + animate`}</strong></p>
      {error && <p style={{ color: 'red' }}>{error}</p>}
      <p>{t`IID`}: <input value={iid} onChange={e => setIid(e.target.value)} placeholder="xxxx-xxxxx-xxxx" /></p>
      <p>{t`Top-left corner`}: <input value={tl} onChange={e => setTl(e.target.value)} placeholder="X_Y or URL" /></p>
      <p>{t`Bottom-right corner`}: <input value={br} onChange={e => setBr(e.target.value)} placeholder="X_Y or URL" /></p>
      <p>{t`Since`}: <input value={since} onChange={e => setSince(e.target.value)} placeholder="1d" /></p>
      <p>
        <label>
          <input type="checkbox" ref={lineToggleRef} onChange={() => { clearTimeout(playRef.current); setIsPlaying(false); }} />{' '}{t`Show red lines`}
        </label>
      </p>
      <button onClick={handleVisualise} disabled={submitting}>{submitting ? '...' : t`Visualise & Animate`}</button>

      {frames.length > 0 && (
        <div style={{ marginTop: '1em', textAlign: 'center' }}>
          <canvas ref={canvasRef} style={{ border: '1px solid #000' }} />
          <input
            type="range"
            disabled={!frames.length || !params}
            min={0}
            max={frames.length - 1}
            value={currentFrame}
            onMouseDown={() => { clearTimeout(playRef.current); setIsPlaying(false); }}
            onChange={e => setCurrentFrame(Number(e.target.value))}
            onMouseUp={() => setIsPlaying(true)}
            style={{ width: '100%' }}
          />
        </div>
      )}
    </div>
  );
}




export default React.memo(ModWatchtools);
