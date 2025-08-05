/*
 * Flood fill algorithm for bucket tool
 */

import { getChunkOfPixel, getOffsetOfPixel } from './utils';

/**
 * Flood fill algorithm that respects canvas boundaries and color matching
 * @param {Object} renderer - The renderer instance
 * @param {Array} startCell - Starting [x, y] coordinates
 * @param {number} targetColor - Color to fill with
 * @param {number} originalColor - Original color to replace
 * @param {number} canvasSize - Canvas size for boundary checking
 * @param {boolean} respectBoundaries - Whether to respect color boundaries (for color mode)
 * @param {number} maxPixels - Maximum pixels to fill (prevent infinite loops)
 * @returns {Array} Array of pixel changes [x, y, colorIndex] sorted by distance from center
 */
export function floodFill(
  renderer,
  startCell,
  targetColor,
  originalColor,
  canvasSize,
  respectBoundaries = true,
  maxPixels = 10000
) {
  if (targetColor === originalColor) {
    return []; // No change needed
  }

  const [startX, startY] = startCell;
  const maxCoords = canvasSize / 2;
  
  // Check if starting point is within canvas bounds
  if (startX < -maxCoords || startX >= maxCoords || 
      startY < -maxCoords || startY >= maxCoords) {
    return [];
  }

  const pixelsToFill = [];
  const visited = new Set();
  const stack = [startCell];

  while (stack.length > 0 && pixelsToFill.length < maxPixels) {
    const [x, y] = stack.pop();
    const key = `${x},${y}`;

    if (visited.has(key)) {
      continue;
    }

    // Check bounds
    if (x < -maxCoords || x >= maxCoords || 
        y < -maxCoords || y >= maxCoords) {
      continue;
    }

    visited.add(key);

    // Get current pixel color
    const currentColor = renderer.getColorIndexOfPixel(x, y);
    
    // For color mode with boundaries, only fill if color matches original
    if (respectBoundaries && currentColor !== originalColor) {
      continue;
    }

    // Calculate distance from start point for sorting
    const distance = Math.sqrt((x - startX) ** 2 + (y - startY) ** 2);
    
    // Add this pixel to fill list with distance
    pixelsToFill.push([x, y, targetColor, distance]);

    // Add neighboring pixels to stack
    stack.push([x + 1, y]);
    stack.push([x - 1, y]);
    stack.push([x, y + 1]);
    stack.push([x, y - 1]);
  }

  // Sort pixels by distance from center for gradual fill effect
  pixelsToFill.sort((a, b) => a[3] - b[3]);
  
  // Remove distance from the result
  return pixelsToFill.map(([x, y, color]) => [x, y, color]);
}

/**
 * Convert pixel changes to chunk-based format for efficient placement
 * @param {Array} pixels - Array of [x, y, colorIndex] changes
 * @param {number} canvasSize - Canvas size
 * @returns {Map} Map of chunk keys to pixel arrays
 */
export function groupPixelsByChunk(pixels, canvasSize) {
  const chunkMap = new Map();

  for (const [x, y, colorIndex] of pixels) {
    const [i, j] = getChunkOfPixel(canvasSize, x, y);
    const offset = getOffsetOfPixel(canvasSize, x, y);
    const chunkKey = `${i},${j}`;
    
    if (!chunkMap.has(chunkKey)) {
      chunkMap.set(chunkKey, []);
    }
    
    chunkMap.get(chunkKey).push([offset, colorIndex]);
  }

  return chunkMap;
} 