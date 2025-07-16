/**
 *
 */

import React from 'react';
import { FiSettings } from 'react-icons/fi';
import { t } from 'ttag';

import useLink from '../hooks/link';


const SettingsButton = () => {
  const link = useLink();

  return (
    <div
      id="settingsbutton"
      className="actionbuttons"
      onClick={() => link('SETTINGS', { target: 'fullscreen' })}
      role="button"
      title={t`Settings`}
      tabIndex={-1}
    >
      <FiSettings />
    </div>
  );
};

export default React.memo(SettingsButton);
