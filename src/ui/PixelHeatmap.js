/*
 * Tracks pixel changes for heatmap visualization
 */

const TILE_SIZE = 256; // Standard chunk size

class PixelHeatmap {
    constructor() {
      this.pixelChanges = new Map(); // Map of "x,y" -> count
      this.lastReset = this.getLastMidnight();
      this.isInitialized = false;
      this.chunkCache = new Map(); // Cache for chunk heatmap canvases
      this.processingQueue = new Set(); // Track chunks being processed
      this.lastProcessedChunk = null;
      this.CHUNKS_PER_FRAME = 1; // Process 1 chunk per frame
      this.spiralIterator = null;
      this.nextChunkToProcess = null; // Track the very next chunk in spiral
    }
  
    getLastMidnight() {
      const now = new Date();
      now.setUTCHours(0, 0, 0, 0);
      return now.getTime();
    }
  
    shouldReset() {
      const now = new Date();
      now.setUTCHours(0, 0, 0, 0);
      return now.getTime() > this.lastReset;
    }
  
    reset() {
      this.pixelChanges.clear();
      this.lastReset = this.getLastMidnight();
      this.isInitialized = false;
      this.chunkCache.clear();
      this.processingQueue.clear();
      this.lastProcessedChunk = null;
      this.spiralIterator = null;
      this.nextChunkToProcess = null;
    }
  
    addPixelChange(x, y) {
      if (this.shouldReset()) {
        this.reset();
      }
      const key = `${x},${y}`;
      this.pixelChanges.set(key, (this.pixelChanges.get(key) || 0) + 1);
      
      // Invalidate chunk cache for this pixel
      const chunkX = Math.floor(x / TILE_SIZE);
      const chunkY = Math.floor(y / TILE_SIZE);
      this.chunkCache.delete(`${chunkX},${chunkY}`);
    }
  
    getPixelChangeCount(x, y) {
      if (this.shouldReset()) {
        return 0; // Local cache is cleared on reset
      }
      const key = `${x},${y}`;
      return this.pixelChanges.get(key) || 0;
    }
  
    // Convert change count to heatmap color (dark blue to light blue)
    getHeatmapColor(count) {
      if (count === 0) return '#000000'; // Black for no changes
      
      // Scale count to 0-1 range, capped at 10 changes
      const intensity = Math.min(count / 10, 1);
      
      // Convert to RGB values (dark blue to light blue)
      // Start with a darker blue (0, 0, 50) and progress to bright blue (0, 100, 255)
      const r = 0; // No red component
      const g = Math.floor(100 * intensity); // Green increases with intensity
      const b = Math.floor(50 + (205 * intensity)); // Blue starts at 50 and goes up to 255
      
      return `rgb(${r},${g},${b})`;
    }

    // Get spiral coordinates for chunk processing
    *getSpiralCoordinates(centerX, centerY, radius) {
      let x = 0;
      let y = 0;
      let dx = 0;
      let dy = -1;
      let t = Math.max(radius, radius);
      let maxI = t * t;
      
      for (let i = 0; i < maxI; i++) {
        if ((-radius <= x) && (x <= radius) && (-radius <= y) && (y <= radius)) {
          yield [centerX + x, centerY + y];
        }
        
        if ((x === y) || ((x < 0) && (x === -y)) || ((x > 0) && (x === 1 - y))) {
          t = dx;
          dx = -dy;
          dy = t;
        }
        x += dx;
        y += dy;
      }
    }

    // Process a single chunk
    processChunk(chunk, chunkX, chunkY) {
      const heatmapCanvas = document.createElement('canvas');
      heatmapCanvas.width = TILE_SIZE;
      heatmapCanvas.height = TILE_SIZE;
      const heatmapCtx = heatmapCanvas.getContext('2d');

      // Draw black background
      heatmapCtx.fillStyle = '#000000';
      heatmapCtx.fillRect(0, 0, TILE_SIZE, TILE_SIZE);

      // Process each pixel in the chunk
      for (let x = 0; x < TILE_SIZE; x++) {
        for (let y = 0; y < TILE_SIZE; y++) {
          const worldX = chunkX * TILE_SIZE + x;
          const worldY = chunkY * TILE_SIZE + y;
          // Use local pixelChanges map for rendering
          const changeCount = this.getPixelChangeCount(worldX, worldY);
          if (changeCount > 0) {
            heatmapCtx.fillStyle = this.getHeatmapColor(changeCount);
            heatmapCtx.fillRect(x, y, 1, 1);
          }
        }
      }

      return heatmapCanvas;
    }

    // Get or create heatmap canvas for a chunk
    getChunkHeatmap(chunk, chunkX, chunkY, centerChunk, viewportRadius) {
      const cacheKey = `${chunkX},${chunkY}`;
      
      // Return cached version if available
      if (this.chunkCache.has(cacheKey)) {
        return this.chunkCache.get(cacheKey);
      }

      // Check if chunk is within viewport
      const dx = chunkX - centerChunk[0];
      const dy = chunkY - centerChunk[1];
      if (Math.abs(dx) > viewportRadius || Math.abs(dy) > viewportRadius) {
        // Return black canvas for chunks outside viewport
        const tempCanvas = document.createElement('canvas');
        tempCanvas.width = TILE_SIZE;
        tempCanvas.height = TILE_SIZE;
        const ctx = tempCanvas.getContext('2d');    
        ctx.fillStyle = '#000000';
        ctx.fillRect(0, 0, TILE_SIZE, TILE_SIZE);
        return tempCanvas;
      }

      // If chunk is already being processed, return black canvas
      if (this.processingQueue.has(cacheKey)) {
        const tempCanvas = document.createElement('canvas');
        tempCanvas.width = TILE_SIZE;
        tempCanvas.height = TILE_SIZE;
        const ctx = tempCanvas.getContext('2d');
        ctx.fillStyle = '#000000';
        ctx.fillRect(0, 0, TILE_SIZE, TILE_SIZE);
        return tempCanvas;
      }

      // Initialize spiral iterator and find the next chunk to process if needed
      if (!this.spiralIterator || this.lastProcessedChunk !== centerChunk.join(',')) {
        this.spiralIterator = this.getSpiralCoordinates(centerChunk[0], centerChunk[1], viewportRadius);
        this.lastProcessedChunk = centerChunk.join(',');
        const next = this.spiralIterator.next();
        this.nextChunkToProcess = next.done ? null : next.value.join(',');
      }

      // Only process this chunk if it's the next one in the spiral
      if (this.nextChunkToProcess === cacheKey) {
        // Add to processing queue
        this.processingQueue.add(cacheKey);

        // Process chunk in next frame
        requestAnimationFrame(() => {
          const heatmapCanvas = this.processChunk(chunk, chunkX, chunkY);
          this.chunkCache.set(cacheKey, heatmapCanvas);
          this.processingQueue.delete(cacheKey);
          
          // Move to the next chunk in the spiral after processing is done
          const next = this.spiralIterator.next();
          this.nextChunkToProcess = next.done ? null : next.value.join(',');
        });
      }

      // Return temporary black canvas while processing or if not the next chunk
      const tempCanvas = document.createElement('canvas');
      tempCanvas.width = TILE_SIZE;
      tempCanvas.height = TILE_SIZE;
      const ctx = tempCanvas.getContext('2d');
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, TILE_SIZE, TILE_SIZE);
      return tempCanvas;
    }

    // Initialize heatmap with current canvas state
    initializeWithCanvas(chunkLoader, canvasSize) {
      if (this.shouldReset()) {
        this.reset();
      }

      // Skip if already initialized
      if (this.isInitialized) return;

      // Get all chunks in view
      const chunks = chunkLoader.chunks;
      if (!chunks) return;

      // First, mark all pixels as black (no changes) locally
      // This will be overwritten by data from Redis where changes exist
      const maxCoords = canvasSize / 2;
      for (let x = -maxCoords; x < maxCoords; x++) {
        for (let y = -maxCoords; y < maxCoords; y++) {
          const key = `${x},${y}`;
          this.pixelChanges.set(key, 0);
        }
      }

      // Then, iterate through all loaded chunks to mark existing pixels
      for (const key in chunks) {
        const chunk = chunks[key];
        if (!chunk) continue;

        // Parse chunk coordinates from key
        const [zoom, cx, cy] = key.split(':').map(Number);
        
        // For each pixel in the chunk
        for (let x = 0; x < TILE_SIZE; x++) {
          for (let y = 0; y < TILE_SIZE; y++) {
            const worldX = cx * TILE_SIZE + x;
            const worldY = cy * TILE_SIZE + y;
            
            // If pixel is not empty (has a color)
            const color = chunk.getColorIndex([x, y]);
            if (color !== null && color !== 0) {
              // We will not add pixel changes here anymore, this will be done server side
              // this.addPixelChange(worldX, worldY);
            }
          }
        }
      }

      this.isInitialized = true;
    }
  }
  
  const pixelHeatmap = new PixelHeatmap();
  export default pixelHeatmap;