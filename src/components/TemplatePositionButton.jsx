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
      'TEMPLATE_POSITION',
      t`Template Position`,
      null,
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
      title={t`Template Position`}
      tabIndex={-1}
    >
      <MdMap />
    </div>
  );
};

export default TemplatePositionButton; 