/**
 * Bucket Tool Button Component
 */

import React, { useCallback } from 'react';
import { useSelector, useDispatch, shallowEqual } from 'react-redux';
import { TbBucket, TbBucketOff } from 'react-icons/tb';
import { t } from 'ttag';

import useLongPress from '../hooks/useLongPress';
import { HOLD_BUCKET } from '../../core/constants';
import { selectHoldBucket } from '../../store/actions';
import { notify } from '../../store/actions/thunks';

const BucketButton = () => {
  const [
    holdBucket,
    showMvmCtrls,
  ] = useSelector((state) => [
    state.gui.holdBucket,
    state.gui.showMvmCtrls,
  ], shallowEqual);
  const dispatch = useDispatch();

  const onLongPress = useCallback(() => {
    let nextMode;
    switch (holdBucket) {
      case HOLD_BUCKET.OFF:
      case HOLD_BUCKET.COLOR:
        if (window.ssv?.backupurl) {
          nextMode = HOLD_BUCKET.HISTORY;
          dispatch(notify(t`History Bucket ON`));
          break;
        }
      // eslint-disable-next-line no-fallthrough
      case HOLD_BUCKET.HISTORY: {
        nextMode = HOLD_BUCKET.TEMPLATE;
        dispatch(notify(t`Template Bucket ON`));
        break;
      }
      // eslint-disable-next-line no-fallthrough
      default:
        if (holdBucket) {
          nextMode = HOLD_BUCKET.OFF;
        } else {
          nextMode = HOLD_BUCKET.COLOR;
        }
    }
    dispatch(selectHoldBucket(nextMode));
  }, [holdBucket, dispatch]);

  const onShortPress = useCallback(() => {
    let nextMode;
    if (holdBucket) {
      nextMode = HOLD_BUCKET.OFF;
    } else {
      nextMode = HOLD_BUCKET.COLOR;
    }
    dispatch(selectHoldBucket(nextMode));
  }, [holdBucket, dispatch]);

  const refCallback = useLongPress(onShortPress, onLongPress);

  let className = 'actionbuttons';
  let title = t`Enable Bucket Tool`;
  switch (holdBucket) {
    case HOLD_BUCKET.COLOR:
      className += ' pressed';
      title = t`Disable Bucket Tool`;
      break;
    case HOLD_BUCKET.HISTORY:
      className += ' phistory pressed';
      title = t`Disable History Bucket`;
      break;
    case HOLD_BUCKET.TEMPLATE:
      className += ' poverlay pressed';
      title = t`Disable Template Bucket`;
      break;
    default:
  }

  return (
    <div
      id="bucketbutton"
      className={className}
      role="button"
      title={title}
      tabIndex={-1}
      ref={refCallback}
      style={{
        bottom: (holdBucket || showMvmCtrls) ? 180 : 98,
      }}
    >
      {(holdBucket) ? <TbBucketOff /> : <TbBucket />}
    </div>
  );
};

export default React.memo(BucketButton); 