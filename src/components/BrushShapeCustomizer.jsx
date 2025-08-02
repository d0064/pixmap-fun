import React from 'react';
import { useSelector, useDispatch, shallowEqual } from 'react-redux';
import { t } from 'ttag';
import { setBrushShape, setCustomBrushShape } from '../store/actions';

const BrushShapeCustomizer = () => {
  const {
    brushShape,
    customBrushShape,
    brushShapes,
  } = useSelector((state) => ({
    brushShape: state.gui.brushShape,
    customBrushShape: state.gui.customBrushShape,
    brushShapes: state.gui.brushShapes,
  }), shallowEqual);

  const dispatch = useDispatch();

  const handleShapeSelect = (shapeName) => {
    dispatch(setBrushShape(shapeName));
  };

  const handleCustomShapeChange = (row, col) => {
    const newShape = customBrushShape.map((r, rowIndex) =>
      r.map((cell, colIndex) => 
        rowIndex === row && colIndex === col ? !cell : cell
      )
    );
    dispatch(setCustomBrushShape(newShape));
  };

  const renderShapePreview = (shape, isSelected, shapeName) => (
    <div
      key={shapeName}
      className={`shape-preview ${isSelected ? 'selected' : ''}`}
      onClick={() => handleShapeSelect(shapeName)}
      style={{
        display: 'inline-block',
        margin: '4px',
        padding: '4px',
        border: isSelected ? '2px solid #007acc' : '1px solid #ccc',
        cursor: 'pointer',
        backgroundColor: isSelected ? '#f0f8ff' : 'white',
      }}
    >
      <div style={{ fontSize: '10px', textAlign: 'center', marginBottom: '2px' }}>
        {shapeName.charAt(0).toUpperCase() + shapeName.slice(1)}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 8px)', gap: '1px' }}>
        {shape.map((row, rowIndex) =>
          row.map((cell, colIndex) => (
            <div
              key={`${rowIndex}-${colIndex}`}
              style={{
                width: '8px',
                height: '8px',
                backgroundColor: cell ? '#333' : '#eee',
                border: '1px solid #ddd',
              }}
            />
          ))
        )}
      </div>
    </div>
  );

  const renderCustomShapeEditor = () => (
    <div style={{ marginTop: '8px' }}>
      <div style={{ fontSize: '12px', marginBottom: '4px' }}>
        {t`Custom Shape Editor (Click to toggle)`}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 16px)', gap: '2px' }}>
        {customBrushShape.map((row, rowIndex) =>
          row.map((cell, colIndex) => (
            <div
              key={`${rowIndex}-${colIndex}`}
              onClick={() => handleCustomShapeChange(rowIndex, colIndex)}
              style={{
                width: '16px',
                height: '16px',
                backgroundColor: cell ? '#333' : '#eee',
                border: '1px solid #ddd',
                cursor: 'pointer',
              }}
            />
          ))
        )}
      </div>
    </div>
  );

  return (
    <div className="setitem">
      <div className="setrow">
        <h3 className="settitle">{t`Brush Shape`}</h3>
      </div>
      <div className="modaldesc">
        {t`Choose a brush shape from the presets or create your own custom shape.`}
      </div>
      <div style={{ marginTop: '8px' }}>
        {Object.entries(brushShapes).map(([shapeName, shape]) =>
          renderShapePreview(shape, brushShape === shapeName, shapeName)
        )}
      </div>
      {brushShape === 'custom' && renderCustomShapeEditor()}
      <div className="modaldivider" />
    </div>
  );
};

export default React.memo(BrushShapeCustomizer); 