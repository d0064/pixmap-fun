/**
 *
 */

import React, { useState, useEffect } from 'react';
import { useDispatch, useSelector, shallowEqual } from 'react-redux';

import { selectColor } from '../store/actions';
import useWindowSize from './hooks/resize';

/*
 * defines the style of the palette
 * based on windowSize
 */
function getStylesByWindowSize(
  paletteOpen,
  windowSize,
  colors,
  clrHide,
  compactPalette,
) {
  const {
    width: windowWidth,
    height: windowHeight,
  } = windowSize;
  const numCal = colors.length - clrHide;

  let flexDirection;
  let spanSize;
  let paletteCols;
  if (windowWidth <= 300 || windowHeight <= 432) {
    // tiny compact palette
    spanSize = 24;
    paletteCols = 5;
    flexDirection = 'row';
  } else if (numCal > 30 || compactPalette) {
    // compact palette
    spanSize = 28;
    paletteCols = 5;
    flexDirection = 'row';
  } else {
    // ordinary palette (one or two columns)
    spanSize = 24;
    paletteCols = (windowHeight < 801) ? 2 : 1;
    flexDirection = 'column';
  }
  const height = Math.ceil(numCal / paletteCols) * spanSize;
  const width = spanSize * paletteCols;

  if (!paletteOpen) {
    return [{
      display: 'flex',
      flexWrap: 'wrap',
      textAlign: 'center',
      lineHeight: 0,
      height: 0,
      width,
      flexDirection,
      visibility: 'hidden',
    }, {
      display: 'block',
      height: 0,
      width: spanSize,
      margin: 0,
      padding: 0,
      visibility: 'hidden',
    }];
  }

  return [{
    display: 'flex',
    flexWrap: 'wrap',
    textAlign: 'center',
    lineHeight: 0,
    height,
    width,
    flexDirection,
    visibility: 'visible',
  }, {
    display: 'block',
    width: spanSize,
    height: spanSize,
    margin: 0,
    padding: 0,
    cursor: 'pointer',
    visibility: 'visible',
  }];
}

const Palette = () => {
  const [render, setRender] = useState(false);

  const [
    paletteOpen,
    compactPalette,
    colors,
    clrIgnore,
    selectedColor,
    userlvl,
  ] = useSelector((state) => [
    state.gui.paletteOpen,
    state.gui.compactPalette,
    state.canvas.palette.colors,
    state.canvas.clrIgnore,
    state.canvas.selectedColor,
    state.user.userlvl,
  ], shallowEqual);
  const dispatch = useDispatch();

  useEffect(() => {
    window.setTimeout(() => {
      if (paletteOpen) setRender(true);
    }, 10);
  }, [paletteOpen]);

  const onTransitionEnd = () => {
    if (!paletteOpen) setRender(false);
  };

  const clrHide = (userlvl === 0) ? clrIgnore : 0;
  const availableColors = colors.slice(clrHide);
  const selectedColorIndex = selectedColor - clrHide;

  // Calculate positions for 2-ring roulette layout with equal spacing
  const calculatePosition = (index, total) => {
    const innerRadius = 60; // Inner ring radius
    const outerRadius = 100; // Outer ring radius
    
    // Distribute colors evenly between inner and outer rings
    const innerRingCount = Math.ceil(total / 2);
    const outerRingCount = total - innerRingCount;
    
    if (index < innerRingCount) {
      // Inner ring - equal spacing
      const angle = (index / innerRingCount) * 2 * Math.PI - Math.PI / 2;
      const x = Math.cos(angle) * innerRadius;
      const y = Math.sin(angle) * innerRadius;
      return { x, y };
    } else {
      // Outer ring - equal spacing
      const ringIndex = index - innerRingCount;
      const angle = (ringIndex / outerRingCount) * 2 * Math.PI - Math.PI / 2;
      const x = Math.cos(angle) * outerRadius;
      const y = Math.sin(angle) * outerRadius;
      return { x, y };
    }
  };

  return (
    (render || paletteOpen) && (
      <div
        id="palettebox"
        className={paletteOpen ? 'show' : 'hidden'}
        onTransitionEnd={onTransitionEnd}
      >
        <div className="color-wheel">
          {/* Center color (selected) */}
          {selectedColorIndex >= 0 && selectedColorIndex < availableColors.length && (
            <div
              className="center-color"
              style={{
                backgroundColor: availableColors[selectedColorIndex],
              }}
              role="button"
              tabIndex={0}
              aria-label={`selected color ${selectedColor}`}
              onClick={() => dispatch(selectColor(selectedColor))}
            />
          )}
          
          {/* Color ring */}
          <div className="color-ring">
            {availableColors.map((color, index) => {
              const position = calculatePosition(index, availableColors.length);
              const isSelected = index === selectedColorIndex;
              
              return (
                <span
                  key={`${color}-${index + clrHide}`}
                  style={{
                    backgroundColor: color,
                    left: `calc(50% + ${position.x}px - 10px)`,
                    top: `calc(50% + ${position.y}px - 10px)`,
                  }}
                  className={isSelected ? 'selected' : ''}
                  role="button"
                  tabIndex={0}
                  aria-label={`color ${index + clrHide}`}
                  onClick={() => dispatch(selectColor(index + clrHide))}
                />
              );
            })}
          </div>
        </div>
      </div>
    )
  );
};

export default React.memo(Palette);
