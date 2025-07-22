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
  const [proxyResults, setProxyResults] = useState({}); // Store proxy results per IP
  const [checkingProxies, setCheckingProxies] = useState({}); // Track which IPs are being checked
  const [detailModal, setDetailModal] = useState(null); // For detailed provider results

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

  // Function to export table data as CSV
  const exportToCSV = () => {
    if (!rows || !columns || !types) return;
    
    // Create array for CSV data
    const csvData = [];
    
    // Build a comprehensive header row that includes all possible columns
    let headerRow = ['#', 'IID', 'ct', 'cidr', 'org', 'pc', 'Faction', 'Username', 'User ID', 'last', 'clr', 'time', 'Proxy'];
    
    // Properly escape CSV values
    const escapeCSV = (value) => {
      if (value === null || value === undefined) return 'N/A';
      const stringValue = String(value);
      
      // Clean up multiline values (like org)
      const cleanedValue = stringValue.replace(/\n/g, ' ');
      
      // If the value contains quotes, commas, or newlines, wrap in quotes and escape internal quotes
      if (cleanedValue.includes('"') || cleanedValue.includes(',')) {
        return `"${cleanedValue.replace(/"/g, '""')}"`;
      }
      return cleanedValue;
    };
    
    // Add header row to CSV data
    csvData.push(headerRow.join(','));
    
    // Process each row
    rows.forEach((row) => {
      // Create a mapping of column types to values for this row
      const rowData = {};
      
      // Add row number
      rowData['#'] = row[0];
      
      // Process each column in the row
      row.slice(1).forEach((val, idx) => {
        const type = types[idx + 1];
        const colName = columns[idx + 1];
        
        if (type === 'user') {
          // Handle user column - split into faction, username, user ID
          if (val === null) {
            rowData['Faction'] = 'N/A';
            rowData['Username'] = 'N/A';
            rowData['User ID'] = 'N/A';
          } else {
            const parts = val.split(',');
            if (parts.length < 2) {
              rowData['Faction'] = 'N/A';
              rowData['Username'] = val || 'N/A';
              rowData['User ID'] = 'N/A';
            } else {
              rowData['Username'] = parts[0] || 'N/A';
              rowData['User ID'] = parts[1] || 'N/A';
              rowData['Faction'] = parts.length > 2 ? parts[2] : 'N/A';
            }
          }
        } else if (type === 'cidr') {
          // Handle CIDR column
          rowData['cidr'] = val || 'N/A';
          
          // Add proxy data
          if (val && val.includes('/')) {
            const ip = val.slice(0, val.indexOf('/'));
            const result = proxyResults[ip];
            if (result && !result.error) {
              const proxyPercentage = result.overall ? (100 - result.overall) : 0;
              rowData['Proxy'] = `${proxyPercentage.toFixed(1)}%`;
            } else {
              rowData['Proxy'] = 'N/A';
            }
          } else {
            rowData['Proxy'] = 'N/A';
          }
        } else if (type === 'ts') {
          // Handle timestamp column - format as HH:MM:SS.sss
          if (val === null) {
            rowData['time'] = 'N/A';
          } else {
            const date = new Date(val);
            const hours = date.getHours();
            const minutes = `0${date.getMinutes()}`.slice(-2);
            const seconds = `0${date.getSeconds()}`.slice(-2);
            const ms = `00${date.getMilliseconds()}`.slice(-3);
            rowData['time'] = `${hours}:${minutes}:${seconds}.${ms}`;
          }
        } else if (colName === 'last') {
          // Handle 'last' column (coordinates)
          rowData['last'] = val || 'N/A';
        } else {
          // Handle all other column types
          rowData[colName] = val !== null ? val : 'N/A';
        }
      });
      
      // Build the CSV row in the exact order of the header
      const csvRow = headerRow.map(header => {
        return escapeCSV(rowData[header] || 'N/A');
      });
      
      csvData.push(csvRow.join(','));
    });
    
    // Create and download the CSV file with proper line breaks and BOM for Excel
    const BOM = '\uFEFF'; // UTF-8 BOM for proper Excel encoding
    const csvContent = BOM + csvData.join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    
    // Format date for filename: YYYY-MM-DDThh_mm_ss
    const now = new Date();
    const dateStr = now.toISOString().slice(0, 19).replace(/:/g, '_').replace('T', 'T');
    link.setAttribute('download', `pixmap-data-${dateStr}.csv`);
    
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleProxyQualityCheck = async (ip) => {
    // Mark this IP as being checked
    setCheckingProxies(prev => ({
      ...prev,
      [ip]: true
    }));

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
      
      // Store the result for this IP
      setProxyResults(prev => ({
        ...prev,
        [ip]: result
      }));
    } catch (err) {
      setResp(`Error: ${err.message}`);
      // Store error state for this IP
      setProxyResults(prev => ({
        ...prev,
        [ip]: { error: err.message }
      }));
    } finally {
      // Remove from checking state
      setCheckingProxies(prev => {
        const newState = { ...prev };
        delete newState[ip];
        return newState;
      });
    }
  };

  const showProxyDetails = (ip, username, userId) => {
    const result = proxyResults[ip];
    if (!result || result.error) return;

    const providers = [
      {
        name: 'ProxyCheck.io',
        result: result.proxycheck?.proxy === 'yes' ? 'PROXY' : 'NO PROXY',
        details: result.proxycheck?.type || 'N/A'
      },
      {
        name: 'IP-API.com',
        result: result.ip_api?.status === 'success' 
          ? (result.ip_api?.proxy ? 'PROXY' : 'NO PROXY') 
          : 'FAILED',
        details: result.ip_api?.message || result.ip_api?.isp || 'N/A'
      },
      {
        name: 'GetIPIntel',
        result: result.getipintel?.success 
          ? (result.getipintel?.proxy || result.getipintel?.score > 0.8 ? 'PROXY' : 'NO PROXY')
          : 'FAILED',
        details: result.getipintel?.success 
          ? `Score: ${(result.getipintel?.score * 100 || 0).toFixed(1)}%`
          : result.getipintel?.message || 'N/A'
      },
      {
        name: 'VPNAPI.io',
        result: result.vpnapi?.security?.proxy || result.vpnapi?.security?.vpn 
          ? 'PROXY' : 'NO PROXY',
        details: result.vpnapi?.security 
          ? `VPN: ${result.vpnapi.security.vpn ? 'Yes' : 'No'}, TOR: ${result.vpnapi.security.tor ? 'Yes' : 'No'}`
          : result.vpnapi?.message || 'N/A'
      },
      {
        name: 'IsProxyIP',
        result: result.isproxyip?.status === 'success'
          ? (result.isproxyip?.proxy === 1 ? 'PROXY' : 'NO PROXY')
          : 'FAILED',
        details: result.isproxyip?.status === 'error' 
          ? (result.isproxyip?.message || 'Invalid API key')
          : (result.isproxyip?.message || 'N/A')
      },
      {
        name: 'FreeGeoIP',
        result: result.freegeoip?.success
          ? (result.freegeoip?.proxy ? 'HOSTING/PROXY' : 'NO PROXY')
          : 'FAILED',
        details: result.freegeoip?.country_name || result.freegeoip?.message || 'N/A'
      }
    ];

    // Add additional providers if available
    if (result.ipqualityscore?.success) {
      providers.push({
        name: 'IPQualityScore',
        result: result.ipqualityscore?.proxy ? 'PROXY' : 'NO PROXY',
        details: `Fraud Score: ${result.ipqualityscore?.fraud_score || 0}%`
      });
    }

    if (!result.ipinfo?.error) {
      providers.push({
        name: 'IPInfo.io',
        result: result.ipinfo?.privacy?.proxy ? 'PROXY' : 'NO PROXY',
        details: result.ipinfo?.company?.name || result.ipinfo?.org || 'N/A'
      });
    }

    if (result.ipwhois?.success) {
      providers.push({
        name: 'IPWhois',
        result: result.ipwhois?.connection?.isp?.toLowerCase().includes('proxy') ? 'PROXY' : 'NO PROXY',
        details: result.ipwhois?.connection?.isp || 'N/A'
      });
    }

    if (result.abuseipdb?.success) {
      providers.push({
        name: 'AbuseIPDB',
        result: result.abuseipdb?.data?.abuseConfidenceScore > 50 ? 'SUSPICIOUS' : 'CLEAN',
        details: `Abuse Score: ${result.abuseipdb?.data?.abuseConfidenceScore || 0}%`
      });
    }

    if (result.ip2location?.response === 'OK') {
      providers.push({
        name: 'IP2Location',
        result: result.ip2location?.is_proxy === 'true' ? 'PROXY' : 'NO PROXY',
        details: result.ip2location?.proxy_type || result.ip2location?.country_name || 'N/A'
      });
    }

    if (result.shodan && result.shodan.success !== false) {
      providers.push({
        name: 'Shodan',
        result: result.shodan?.org?.toLowerCase().includes('hosting') || 
                result.shodan?.org?.toLowerCase().includes('datacenter') || 
                result.shodan?.org?.toLowerCase().includes('cloud') ? 'HOSTING' : 'RESIDENTIAL',
        details: result.shodan?.org || result.shodan?.isp || 'N/A'
      });
    }

    // Calculate inverted percentage (percentage it's a proxy)
    const proxyPercentage = result.overall ? (100 - result.overall) : 0;
    const isProxy = proxyPercentage >= 30;

    setDetailModal({
      ip,
      username,
      userId,
      providers,
      averageScore: proxyPercentage.toFixed(1),
      conclusion: isProxy ? 'PROXY' : 'NO PROXY',
      showIP: false // Initially hide IP
    });
  };

  const getProxyDisplayText = (ip) => {
    const result = proxyResults[ip];
    if (!result) return null;
    if (result.error) return 'Error';
    
    // Invert the percentage - show percentage it's a proxy
    const proxyPercentage = result.overall ? (100 - result.overall) : 0;
    return `${proxyPercentage.toFixed(1)}%`;
  };

  const getProxyColor = (ip) => {
    const result = proxyResults[ip];
    if (!result || result.error) return '#ccc';
    
    const proxyPercentage = result.overall ? (100 - result.overall) : 0;
    if (proxyPercentage >= 70) return '#ff4444'; // High proxy probability - red
    if (proxyPercentage >= 30) return '#ffaa00'; // Medium proxy probability - orange  
    return '#00aa00'; // Low proxy probability - green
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
        {detailModal && (
          <div className="respbox">
            <h3>
              Proxy Analysis Details for {detailModal.username && detailModal.userId 
                ? `${detailModal.username} (ID: ${detailModal.userId})` 
                : detailModal.ip}
            </h3>
            {detailModal.username && detailModal.userId && (
              <div style={{ marginBottom: '10px' }}>
                <button
                  type="button"
                  onClick={() => setDetailModal(prev => ({ ...prev, showIP: !prev.showIP }))}
                  style={{
                    fontSize: '12px',
                    padding: '3px 8px',
                    border: '1px solid #666',
                    borderRadius: '3px',
                    backgroundColor: '#f0f0f0',
                    cursor: 'pointer',
                    marginRight: '10px'
                  }}
                >
                  {detailModal.showIP ? 'Hide IP' : 'Show IP'}
                </button>
                {detailModal.showIP && (
                  <span style={{ color: '#666', fontSize: '12px' }}>
                    IP: {detailModal.ip}
                  </span>
                )}
              </div>
            )}
            <div style={{ marginBottom: '15px' }}>
              <strong>Average Score: {detailModal.averageScore}% → {detailModal.conclusion}</strong>
              {detailModal.conclusion === 'PROXY' && <span style={{ color: '#ff4444', marginLeft: '10px' }}>(≥ 30%)</span>}
              {detailModal.conclusion === 'NO PROXY' && <span style={{ color: '#00aa00', marginLeft: '10px' }}>(&lt; 30%)</span>}
            </div>
            <h4>Provider Results:</h4>
            {detailModal.providers.map((provider, index) => (
              <div key={index} style={{ marginBottom: '8px', paddingLeft: '10px' }}>
                <strong>{provider.name}:</strong>{' '}
                <span style={{ 
                  color: provider.result === 'PROXY' ? '#ff4444' : 
                        provider.result === 'NO PROXY' ? '#00aa00' : '#666',
                  fontWeight: 'bold'
                }}>
                  {provider.result}
                </span>
                {provider.details && provider.details !== 'N/A' && (
                  <span style={{ color: '#666', marginLeft: '5px' }}>
                    ({provider.details})
                  </span>
                )}
              </div>
            ))}
            <span
              role="button"
              tabIndex={-1}
              className="modallink"
              onClick={() => setDetailModal(null)}
              style={{ marginTop: '15px', display: 'inline-block' }}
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
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
            <span style={{ fontWeight: 'bold' }}>{rows.length} {rows.length === 1 ? 'result' : 'results'}</span>
            <button
              type="button"
              onClick={exportToCSV}
              style={{
                fontSize: '12px',
                padding: '4px 8px',
                backgroundColor: '#4CAF50',
                color: 'white',
                border: 'none',
                borderRadius: '3px',
                cursor: 'pointer'
              }}
            >
              Export to CSV
            </button>
          </div>
          <table style={{ fontSize: 11, borderCollapse: 'collapse' }}>
            <thead>
              <tr>
                {columns.slice(1).map((col, ind) => {
                  // If this is the user column, split it into three columns
                  if (types[ind + 1] === 'user') {
                    return (
                      <React.Fragment key={col}>
                        <th
                          style={{
                            cursor: 'pointer',
                            padding: '4px 6px',
                            fontWeight: sortBy - 1 === ind ? 'normal' : 'bold',
                            backgroundColor: '#f0f0f0',
                            position: 'sticky',
                            top: 0,
                          }}
                          onClick={() => {
                            if (sortBy - 1 === ind) {
                              setSortAsc(!sortAsc);
                            } else {
                              setSortBy(ind + 1);
                            }
                          }}
                        >Faction</th>
                        <th
                          style={{
                            cursor: 'pointer',
                            padding: '4px 6px',
                            fontWeight: 'bold',
                            backgroundColor: '#f0f0f0',
                            position: 'sticky',
                            top: 0,
                          }}
                          onClick={() => {
                            if (sortBy - 1 === ind) {
                              setSortAsc(!sortAsc);
                            } else {
                              setSortBy(ind + 1);
                            }
                          }}
                        >Username</th>
                        <th
                          style={{
                            cursor: 'pointer',
                            padding: '4px 6px',
                            fontWeight: 'bold',
                            backgroundColor: '#f0f0f0',
                            position: 'sticky',
                            top: 0,
                          }}
                          onClick={() => {
                            if (sortBy - 1 === ind) {
                              setSortAsc(!sortAsc);
                            } else {
                              setSortBy(ind + 1);
                            }
                          }}
                        >User ID</th>
                      </React.Fragment>
                    );
                  }
                  
                  return (
                    <th
                      key={col}
                      style={{
                        cursor: 'pointer',
                        padding: '4px 6px',
                        fontWeight: sortBy - 1 === ind ? 'normal' : 'bold',
                        backgroundColor: '#f0f0f0',
                        position: 'sticky',
                        top: 0,
                      }}
                      onClick={() => {
                        if (sortBy - 1 === ind) {
                          setSortAsc(!sortAsc);
                        } else {
                          setSortBy(ind + 1);
                        }
                      }}
                    >{col}</th>
                  );
                })}
                {/* Add Proxy column for CIDR rows */}
                {types.includes('cidr') && <th style={{ padding: '4px 6px', backgroundColor: '#f0f0f0', position: 'sticky', top: 0 }}>Proxy</th>}
              </tr>
            </thead>
            <tbody style={{ userSelect: 'text' }}>
              {rows.sort((a, b) => compare(a[sortBy], b[sortBy], sortAsc))
                .map((row) => (
                  <tr key={row[0]}>
                    {row.slice(1).map((val, ind) => {
                      const type = types[ind + 1];
                      if (val === null) {
                        return (<td style={{ padding: '2px 6px' }} key={type}>N/A</td>);
                      }
                      switch (type) {
                        case 'ts': {
                          const date = new Date(val);
                          const hours = date.getHours();
                          const minutes = `0${date.getMinutes()}`.slice(-2);
                          const seconds = `0${date.getSeconds()}`.slice(-2);
                          const ms = `00${date.getMilliseconds()}`.slice(-3);
                          return (
                            <td style={{ padding: '2px 6px' }} key={type} title={date.toLocaleDateString()}>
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
                            return (<td style={{ padding: '2px 6px' }} key={type}>{val}</td>);
                          }
                          const color = `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
                          return (
                            <td
                              key={type}
                              style={{ backgroundColor: color, padding: '2px 6px' }}
                            >{val}</td>
                          );
                        }
                        case 'coord': {
                          const cid = (cidColumn > 0)
                            ? row[cidColumn] : selectedCanvas;
                          const ident = canvases[cid] && canvases[cid].ident;
                          const coords = `./#${ident},${val},47`;
                          return (
                            <td style={{ padding: '2px 6px' }} key={type}>
                              <a href={coords}>{val}</a>
                            </td>
                          );
                        }
                        case 'flag': {
                          const flag = val.toLowerCase();
                          return (
                            <td style={{ padding: '2px 6px' }} key={type} title={val}><img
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
                          return (<td style={{ padding: '2px 6px' }} key={type}>{ident}</td>);
                        }
                        case 'cidr': {
                          const ip = val.slice(0, val.indexOf('/'));
                          return (
                            <td style={{ padding: '2px 6px' }} key={type}>
                              <span
                                role="button"
                                tabIndex={-1}
                                style={{
                                  cursor: 'pointer',
                                  whiteSpace: 'initial',
                                }}
                                title={t`Copy to Clipboard`}
                                onClick={() => copyTextToClipboard(ip)}
                              >{val}</span>
                            </td>
                          );
                        }
                        case 'uuid': {
                          return (
                            <td style={{ padding: '2px 6px' }} key={type}>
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
                          const parts = val.split(',');
                          if (parts.length < 2) {
                            return (
                              <React.Fragment key={type}>
                                <td style={{ padding: '2px 6px' }}></td>
                                <td style={{ padding: '2px 6px' }}>{val}</td>
                                <td style={{ padding: '2px 6px' }}></td>
                              </React.Fragment>
                            );
                          }
                          
                          const username = parts[0];
                          const userId = parts[1];
                          const factionTag = parts.length > 2 ? parts[2] : null;
                          
                          return (
                            <React.Fragment key={type}>
                              <td style={{ padding: '2px 6px' }}>
                                {factionTag && (
                                  <span
                                    style={{
                                      color: '#FF6B35',
                                      fontWeight: 'bold',
                                      fontSize: '0.9em',
                                    }}
                                    title={`Faction: ${factionTag}`}
                                  >
                                    {factionTag}
                                  </span>
                                )}
                              </td>
                              <td style={{ padding: '2px 6px' }}>
                                <span
                                  role="button"
                                  tabIndex={-1}
                                  style={{
                                    cursor: 'pointer',
                                    whiteSpace: 'initial',
                                  }}
                                  title={t`Copy Username to Clipboard`}
                                  onClick={() => copyTextToClipboard(username)}
                                >
                                  {username}
                                </span>
                              </td>
                              <td style={{ padding: '2px 6px' }}>
                                <span
                                  role="button"
                                  tabIndex={-1}
                                  style={{
                                    cursor: 'pointer',
                                    whiteSpace: 'initial',
                                  }}
                                  title={t`Copy User ID to Clipboard`}
                                  onClick={() => copyTextToClipboard(userId)}
                                >
                                  {userId}
                                </span>
                              </td>
                            </React.Fragment>
                          );
                        }
                        default: {
                          return (<td style={{ padding: '2px 6px' }} key={type}>{val}</td>);
                        }
                      }
                    })}
                    {/* Add Proxy result cell for CIDR rows */}
                    {types.includes('cidr') && (() => {
                      const cidrIndex = types.indexOf('cidr');
                      const cidrValue = row[cidrIndex];
                      if (cidrValue) {
                        const ip = cidrValue.slice(0, cidrValue.indexOf('/'));
                        const isChecking = checkingProxies[ip];
                        const hasResult = proxyResults[ip];
                        
                        // Extract user information from the same row
                        const userIndex = types.indexOf('user');
                        let username = null;
                        let userId = null;
                        if (userIndex >= 0 && row[userIndex]) {
                          const userValue = row[userIndex];
                          const parts = userValue.split(',');
                          if (parts.length >= 2) {
                            username = parts[0];
                            userId = parts[1];
                          } else {
                            username = userValue;
                          }
                        }
                        
                        if (isChecking) {
                          // Show loading state
                          return (
                            <td style={{ padding: '2px 6px' }} key="proxy">
                              <span style={{ color: '#999', fontStyle: 'italic' }}>
                                Checking...
                              </span>
                            </td>
                          );
                        } else if (hasResult) {
                          // Show result with click for details
                          const displayText = getProxyDisplayText(ip);
                          const color = getProxyColor(ip);
                          
                          return (
                            <td style={{ padding: '2px 6px' }} key="proxy">
                              {displayText ? (
                                <span
                                  role="button"
                                  tabIndex={-1}
                                  style={{
                                    cursor: 'pointer',
                                    color: color,
                                    fontWeight: 'bold',
                                    textDecoration: 'underline'
                                  }}
                                  title={t`Click for details`}
                                  onClick={() => showProxyDetails(ip, username, userId)}
                                >
                                  {displayText}
                                </span>
                              ) : (
                                <span style={{ color: '#ff4444' }}>Error</span>
                              )}
                            </td>
                          );
                        } else {
                          // Show check button
                          return (
                            <td style={{ padding: '2px 6px' }} key="proxy">
                              <button
                                type="button"
                                style={{
                                  fontSize: '10px',
                                  padding: '2px 6px',
                                  border: '1px solid #ccc',
                                  borderRadius: '3px',
                                  backgroundColor: '#f0f0f0',
                                  cursor: 'pointer'
                                }}
                                onClick={() => handleProxyQualityCheck(ip)}
                                title={t`Check proxy status for this IP`}
                              >
                                Check
                              </button>
                            </td>
                          );
                        }
                      }
                      return (<td style={{ padding: '2px 6px' }} key="proxy">N/A</td>);
                    })()}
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
  const [dims, setDims] = useState(null);
  const [params, setParams] = useState(null);
  const [currentFrame, setCurrentFrame] = useState(0);

  const canvasRef = useRef(null);
  const lineToggleRef = useRef(null);

  useEffect(() => {
    if (dims && frames.length) {
      const canvas = canvasRef.current;
      canvas.width = dims.widthPx * dims.scale;
      canvas.height = dims.heightPx * dims.scale;
      drawFrame(currentFrame);
    }
  }, [dims, frames, currentFrame]);

  const parseCoord = (str) => {
    const nums = str.match(/-?\d+/g);
    if (!nums || nums.length < 2) throw new Error('Invalid coordinate format: ' + str);
    return nums.slice(0, 2).map(n => parseInt(n, 10));
  };

  const drawFrame = (idx) => {
    const canvas = canvasRef.current;
    if (!canvas || !params) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const showLines = lineToggleRef.current?.checked;

    for (let i = 0; i <= idx; i++) {
      const f = frames[i];
      if (!f) continue;
      ctx.fillStyle = `rgb(${f.col[0]},${f.col[1]},${f.col[2]})`;
      ctx.fillRect(f.x, f.y, f.scale, f.scale);
      if (showLines && i > 0) {
        const p = frames[i - 1];
        ctx.beginPath();
        ctx.moveTo(p.x + p.scale / 2, p.y + p.scale / 2);
        ctx.lineTo(f.x + f.scale / 2, f.y + f.scale / 2);
        ctx.strokeStyle = 'red';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }
  };

  const handleVisualise = async () => {
    setSubmitting(true);
    setError('');
    try {
      const offset = parseInterval(since);
      if (!offset) throw new Error('Invalid time format');

      const [x1i, y1i] = parseCoord(tl);
      const [x2i, y2i] = parseCoord(br);
      const [x1, x2] = x1i < x2i ? [x1i, x2i] : [x2i, x1i];
      const [y1, y2] = y1i < y2i ? [y1i, y2i] : [y2i, y1i];

      const res = await fetch(`${shardOrigin}/api/modtools`, {
        method: 'POST',
        credentials: 'include',
        body: new URLSearchParams({
          watchaction: 'all',
          canvasid: canvasId,
          ulcoor: `${x1}_${y1}`,
          brcoor: `${x2}_${y2}`,
          time: String(Date.now() - offset),
          iid,
        }),
      });

      const data = await res.json();
      const rows = Array.isArray(data) ? data : data.rows;
      if (!rows?.length) throw new Error('No pixels returned');
      rows.sort((a, b) => a[3] - b[3]);

      const coords = rows.map(r => r[1].split(',').map(Number));
      const xs = coords.map(c => c[0]);
      const ys = coords.map(c => c[1]);
      const minX = Math.min(...xs);
      const minY = Math.min(...ys);
      const buf = 10;
      const scale = 4;
      const gx1 = minX - buf;
      const gy1 = minY - buf;
      const widthPx = Math.max(...xs) - gx1 + buf + 1;
      const heightPx = Math.max(...ys) - gy1 + buf + 1;
      setDims({ widthPx, heightPx, scale });

      const startTime = rows[0][3];
      const colors = canvases[canvasId]?.colors || [];
      const newFrames = rows.map(r => {
        const [x, y] = r[1].split(',').map(Number);
        return {
          x: (x - gx1) * scale,
          y: (y - gy1) * scale,
          col: colors[r[2]] || [0, 0, 0],
          delay: Math.max(1, Math.floor((r[3] - startTime) / 50)),
          scale
        };
      });

      setParams({ scale });
      setFrames(newFrames);
    } catch (e) {
      setError(e.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSlider = (e) => {
    const idx = Number(e.target.value);
    setCurrentFrame(idx);
  };

  return (
    <div className="content">
      <hr />
      <p><strong>Visualise pixels in an area</strong></p>
      {error && <p style={{ color: 'red' }}>{error}</p>}
      <p>IID: <input value={iid} onChange={e => setIid(e.target.value)} placeholder="xxxx-xxxxx-xxxx" /></p>
      <p>Top-left corner: <input value={tl} onChange={e => setTl(e.target.value)} placeholder="X_Y" /></p>
      <p>Bottom-right corner: <input value={br} onChange={e => setBr(e.target.value)} placeholder="X_Y" /></p>
      <p>Since: <input value={since} onChange={e => setSince(e.target.value)} placeholder="1d" /></p>
      <p>
        <label>
          <input type="checkbox" ref={lineToggleRef} /> Show red lines
        </label>
      </p>
      <button onClick={handleVisualise} disabled={submitting}>
        {submitting ? '...' : 'Visualise'}
      </button>

      {frames.length > 0 && dims && (
        <div style={{ textAlign: 'center', marginTop: '1em' }}>
          <canvas ref={canvasRef} style={{ border: '1px solid #000' }} />
          <input
            type="range"
            min={0}
            max={frames.length - 1}
            value={currentFrame}
            onChange={handleSlider}
            style={{ width: '100%' }}
          />
        </div>
      )}
    </div>
  );
}

export default React.memo(ModWatchtools);
