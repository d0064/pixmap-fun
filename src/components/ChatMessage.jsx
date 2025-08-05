import React, { useRef, useCallback, useMemo } from 'react';
import { useSelector } from 'react-redux';

import { MarkdownParagraph } from './Markdown';
import {
  colorFromText,
  setBrightness,
  getDateTimeString,
} from '../core/utils';
import { selectIsDarkMode } from '../store/selectors/gui';
import { parseParagraph } from '../core/MarkdownParser';

const ChatMessage = React.memo(function ChatMessage({
  name,
  ownName,
  uid,
  country,
  msg,
  ts,
  openCm,
  factionTag,
  channelId,
  messageId,
}) {
  const isDarkMode = useSelector(selectIsDarkMode);
  const refEmbed = useRef();
  
  // Memoize className to prevent re-computation on every render
  const className = useMemo(() => {
    let cls = 'msg'; // This is a message, so add the 'msg' class

    // Add classes based on who sent the message
    if (name === 'info') {
      cls += ' info';
    } else if (name === 'event') {
      cls += ' event';
    } else if (name == ownName) {
      cls += ' chat-author';
    }

    // Add classes based on the first character of the message
    if (msg.charAt(0) === '>') {
      cls += ' greentext';
    } else if (msg.charAt(0) === '<') {
      cls += ' redtext';
    }

    // Add classes based on the country of the message
    if (country == 'zz') {
      cls += ' chat-mod';
    }

    return cls;
  }, [name, ownName, msg, country]);

  // Only show faction tag if it's a non-empty, non-whitespace string
  const hasFactionTag = useMemo(() => Boolean(
    typeof factionTag === 'string' && factionTag.trim().length > 0
  ), [factionTag]);

  // Memoize parsed paragraph to prevent re-parsing on every render
  const pArray = useMemo(() => parseParagraph(msg, {
    preserveFormatting: true,
    handleCanvasLinks: true,
    handleMentions: true
  }), [msg]);

  // Memoize color calculation
  const nameColor = useMemo(() => setBrightness(colorFromText(name), isDarkMode), [name, isDarkMode]);

  // Memoize event handlers to prevent recreation on each render
  const handleNameClick = useCallback((event) => {
    openCm(event.clientX, event.clientY, name, uid);
  }, [openCm, name, uid]);

  return (
    <li className="msglistelem">
      <div className="msgcont">
        <span className={className}>
          {(!className.includes('info') && !className.includes('event')) && (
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
                  color: nameColor,
                  cursor: 'pointer',
                }}
                role="button"
                title={name}
                tabIndex={-1}
                onClick={handleNameClick}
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
});

export default ChatMessage;
