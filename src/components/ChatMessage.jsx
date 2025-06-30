import React, { useRef } from 'react';
import { useSelector } from 'react-redux';

import { MarkdownParagraph } from './Markdown';
import {
  colorFromText,
  setBrightness,
  getDateTimeString,
} from '../core/utils';
import { selectIsDarkMode } from '../store/selectors/gui';
import { parseParagraph } from '../core/MarkdownParser';



function ChatMessage({
  name,
  uid,
  country,
  msg,
  ts,
  openCm,
  factionTag,
}) {
  const isDarkMode = useSelector(selectIsDarkMode);
  const refEmbed = useRef();

  const isInfo = (name === 'info');
  const isEvent = (name === 'event');
  let className = 'msg';
  if (isInfo) {
    className += ' info';
  } else if (isEvent) {
    className += ' event';
  } else if (msg.charAt(0) === '>') {
    className += ' greentext';
  } else if (msg.charAt(0) === '<') {
    className += ' redtext';
  }

  // Only show faction tag if it's a non-empty, non-whitespace string
  const hasFactionTag = Boolean(
    typeof factionTag === 'string' && factionTag.trim().length > 0
  );

  const pArray = parseParagraph(msg, {
    preserveFormatting: true,
    handleCanvasLinks: true,
    handleMentions: true
  });

  return (
    <li className="chatmsg" ref={refEmbed}>
      <div className="msgcont">
        <span className={className}>
          {(!isInfo && !isEvent) && (
            <React.Fragment key="name">
              <img
                className="chatflag"
                alt=""
                title={country}
                src={`/cf/${country}.gif`}
              />
              {hasFactionTag && (
                <span
                  className="faction-tag"
                  style={{
                    color: '#FF6B35',
                    fontWeight: 'bold',
                    marginRight: '4px',
                    fontSize: '0.9em',
                  }}
                  title={`Faction: ${factionTag}`}
                >
                  [{factionTag}]
                </span>
              )}
              <span
                className="chatname"
                style={{
                  color: setBrightness(colorFromText(name), isDarkMode),
                  cursor: 'pointer',
                }}
                role="button"
                title={name}
                tabIndex={-1}
                onClick={(event) => {
                  openCm(event.clientX, event.clientY, name, uid);
                }}
              >
                {name}
              </span>
              {': '}
            </React.Fragment>
          )}
          <MarkdownParagraph 
            refEmbed={refEmbed} 
            pArray={pArray}
            preserveFormatting={true}
          />
        </span>
        <span className="chatts">
          {getDateTimeString(ts)}
        </span>
      </div>
    </li>
  );
}

export default React.memo(ChatMessage);
