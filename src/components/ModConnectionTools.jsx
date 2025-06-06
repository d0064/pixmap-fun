import React, { useState } from 'react';
import { t } from 'ttag';

import { shardOrigin } from '../store/actions/fetch';

async function submitConnectionAction(
  type,
  value,
  callback,
) {
  const data = new FormData();
  data.append('connectionaction', type);
  data.append('value', value);
  try {
    const resp = await fetch(`${shardOrigin}/api/modtools`, {
      credentials: 'include',
      method: 'POST',
      body: data,
    });
    const result = await resp.text();
    callback(result);
  } catch (err) {
    callback(`Error: ${err.message}`);
  }
}

function ModConnectionTools() {
  const [type, setType] = useState('ip');
  const [value, setValue] = useState('');
  const [result, setResult] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    submitConnectionAction(type, value, setResult);
  };

  return (
    <div className="modtools">
      <div className="content">
        <h3>{t`Connection Tracker`}</h3>
        <form onSubmit={handleSubmit}>
          <div>
            <select
              value={type}
              onChange={(e) => setType(e.target.value)}
            >
              <option value="ip">{t`IP Address`}</option>
              <option value="id">{t`User ID`}</option>
              <option value="iid">{t`IID`}</option>
            </select>
            <input
              type="text"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder={t`Enter value to check`}
            />
            <button type="submit">{t`Check Connections`}</button>
          </div>
        </form>
        {result && (
          <div className="result">
            {result}
          </div>
        )}
      </div>
    </div>
  );
}

export default ModConnectionTools; 