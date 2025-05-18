import React from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { t } from 'ttag';
import { MdMap } from 'react-icons/md';
import { openWindow } from '../store/actions/windows';

const TemplatePositionButton = () => {
  const dispatch = useDispatch();
  const is3D = useSelector((state) => state.canvas.is3D);

  const handleClick = () => {
    dispatch(openWindow(
      'SETTINGS',
      t`Templates`,
      { focusTemplates: true },
      false,
      true,
    ));
  };

  if (is3D) return null;

  return (
    <div
      id="templatebutton"
      className="actionbuttons"
      onClick={handleClick}
      role="button"
      title={t`Templates`}
      tabIndex={-1}
    >
      <MdMap />
    </div>
  );
};

export default TemplatePositionButton; 