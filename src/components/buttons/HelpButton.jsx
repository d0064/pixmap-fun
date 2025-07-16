/**
 *
 */

import React from 'react';
import { FiHelpCircle } from 'react-icons/fi';
import { t } from 'ttag';

import useLink from '../hooks/link';

const HelpButton = () => {
  const link = useLink();

  return (
    <div
      id="helpbutton"
      className="actionbuttons"
      onClick={() => link('HELP', { target: 'fullscreen' })}
      role="button"
      title={t`Help`}
      tabIndex={-1}
    >
      <FiHelpCircle />
    </div>
  );
};

export default React.memo(HelpButton);
