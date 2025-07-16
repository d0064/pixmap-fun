import React from 'react';
import { FiUsers } from 'react-icons/fi';
import { t } from 'ttag';

import useLink from '../hooks/link';

const UsersButton = () => {
  const link = useLink();

  return (
    <div
      id="usersbutton"
      className="actionbuttons"
      onClick={() => link('USERS', { target: 'fullscreen' })}
      role="button"
      title={t`Users`}
      tabIndex={-1}
    >
      <FiUsers />
    </div>
  );
};

export default React.memo(UsersButton); 