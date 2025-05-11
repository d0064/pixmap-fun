import React, { useState } from 'react';

const canvasData = [
  {
    name: 'Game rules',
    rules: [
      'Proxy, vpn, bots, ip-reset, etc. is forbidden - permaban',
      'Botting ban can be appealed after 1 month',
      'Others can be appealed after 1 week',
      'Nazism, fascism, communism, extremism, terrorism, homophobia, racism, religion hatred are forbidden',
      '3 days ban - appealable after 1 day',
      'NSFW content is forbidden',
      'Only 2 devices',
      'No new land on sea',
      'No sinking',
      'No griefing - Griefing is when ALL the following conditions are met:',
      '   - Minimum of 500 pixels',
      '   - Random color',
      '   - Random placement',
      '   - Unrelated to a faction',
      'Punishments for rules 3 to 6 are left to Mods discretion',
      'Blobs are tolerated up to 90,000 pixels (300x300)',
      'After that, they must have a good pattern or good arts.',
      'Requests can be made for mods to vote.'
    ]
  }
];

function Rules() {
  const [selectedCanvas, selectCanvas] = useState('Game rules');

  const canvas = selectedCanvas ? canvasData.find((canvas) => canvas.name === selectedCanvas) : null;

  return (
    <>
      <div className="content" style={{ display: 'flex', flexDirection: 'row', justifyContent: 'center', gap: '10px' }}>
        {canvasData.map((canvas, ind) => (
          <React.Fragment key={canvas.name}>
            <span
              role="button"
              tabIndex={0}
              className={
                (selectedCanvas === canvas.name) ? 'modallink selected' : 'modallink'
              }
              onClick={() => selectCanvas(canvas.name)}
              style={{ cursor: 'pointer', padding: '5px 10px', fontSize: '16px', fontWeight: 'bold', textAlign: 'center' }}
            >
              {canvas.name}
            </span>
            {(ind !== canvasData.length - 1) && <span className="hdivider" />}
          </React.Fragment>
        ))}
      </div>
      {canvas && (
        <div style={{ textAlign: 'center', marginTop: '20px' }}>
          {canvas.rules.map((rule, ind) => (
            <div key={ind} style={{ marginBottom: '20px' }}>
              {ind === 0 && <div style={{ borderTop: '1px solid #ccc', margin: '10px auto', width: '50%' }} />}
              <p style={{ margin: '10px', fontSize: '16px', lineHeight: '1.6' }}>{rule}</p>
              {ind !== canvas.rules.length - 1 && <div style={{ borderTop: '1px solid #ccc', margin: '10px auto', width: '50%' }} />}
            </div>
          ))}
          <hr style={{ borderTop: '1px solid #ccc', margin: '10px auto', width: '50%' }} />
        </div>
      )}
    </>
  );
}

export default React.memo(Rules);
