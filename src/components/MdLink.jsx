/*
 * Renders a markdown link
 * Also provides previews
 * Links are assumed to start with protocol (http:// etc.)
 */
import React, { useState } from 'react';
import ReactDOM from 'react-dom';
import { HiArrowsExpand, HiStop } from 'react-icons/hi';

import { getLinkDesc } from '../core/utils';
import EMBEDS from './embeds';
import { isPopUp } from './windows/popUpAvailable';

const titleAllowed = [
  'odysee',
  'twitter',
  'matrix.pixelplanet.fun',
  'youtube',
  'youtu.be',
  't.me',
];

const MdLink = ({ href, title, refEmbed }) => {
  const [showEmbed, setShowEmbed] = useState(false);

  const desc = getLinkDesc(href);

  // handle pixelplanet and pixmap links differently
  if ((desc === window.location.hostname || desc === 'pixmap.fun') && href.includes('/#')) {
    // If href is already a full URL, use it as-is
    if (href.startsWith('http://') || href.startsWith('https://')) {
      return (
        <a 
          href={href}
          style={{ color: '#007bff', textDecoration: 'underline', cursor: 'pointer' }}
          onClick={(e) => {
            e.preventDefault();
            window.location.href = href;
          }}
        >
          {title || href}
        </a>
      );
    }
    // grab everything after the # since we need the full path
    const path = href.substring(href.indexOf('#'));
    // if it's a pixmap link, use our current domain instead
    const linkPath = desc === 'pixmap.fun' 
      ? `${window.location.origin}${path}`
      : path;
    return (
      <a 
        href={linkPath}
        style={{ color: '#007bff', textDecoration: 'underline', cursor: 'pointer' }}
        onClick={(e) => {
          e.preventDefault();
          window.location.href = linkPath;
        }}
      >
        {title || href}
      </a>
    );
  }

  const embedObj = EMBEDS[desc];
  const embedAvailable = embedObj && embedObj[1](href);
  const Embed = embedObj && embedObj[0];

  let parsedTitle;
  if (title && titleAllowed.includes(desc)) {
    parsedTitle = title;
  } else if (embedAvailable && embedObj[2]) {
    parsedTitle = embedObj[2](href);
  } else {
    parsedTitle = href;
  }

  return (
    <>
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
      >
        {parsedTitle}
      </a>
      {(embedAvailable) && (
        <>
          &nbsp;
          {(embedObj[3])
            && (
            <img
              style={{
                width: '1em',
                height: '1em',
                verticalAlign: 'middle',
              }}
              src={embedObj[3]}
              alt={`${desc}-icon`}
            />
            )}
          <span
            style={{ cursor: 'pointer' }}
            onClick={() => setShowEmbed(!showEmbed)}
          >
            {(showEmbed)
              ? (
                <HiStop
                  className="ebcl"
                />
              )
              : (
                <HiArrowsExpand
                  className="ebex"
                />
              )}
          </span>
        </>
      )}
      {showEmbed && embedAvailable && (
        (refEmbed && refEmbed.current)
          ? ReactDOM.createPortal(
            <Embed url={href} />,
            refEmbed.current,
          ) : (
            <Embed url={href} />
          )
      )}
    </>
  );
};

export default React.memo(MdLink);
