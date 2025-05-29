/*
 * Heatmap data storage in Redis
 */
import { commandOptions } from 'redis';
import client from './client';
import { getDateKeyOfTs } from '../../core/utils';

const HEATMAP_KEY_PREFIX = 'heatmap';
const UINT_SIZE = 'u8';

class RedisHeatmap {
  static async getPixelChangeCount(canvasId, x, y) {
    const key = `${HEATMAP_KEY_PREFIX}:${canvasId}:${x}:${y}`;
    const count = await client.get(key);
    return count ? parseInt(count, 10) : 0;
  }

  static async incrementPixelChange(canvasId, x, y) {
    const key = `${HEATMAP_KEY_PREFIX}:${canvasId}:${x}:${y}`;
    await client.incr(key);
  }

  static async resetDaily() {
    // Get all heatmap keys
    const keys = await client.keys(`${HEATMAP_KEY_PREFIX}:*`);
    if (keys.length > 0) {
      await client.del(keys);
    }
  }

  static async getChunkChanges(canvasId, i, j) {
    const key = `${HEATMAP_KEY_PREFIX}:${canvasId}:chunk:${i}:${j}`;
    const data = await client.get(commandOptions({ returnBuffers: true }), key);
    return data || Buffer.alloc(0);
  }

  static async setChunkChanges(canvasId, i, j, data) {
    const key = `${HEATMAP_KEY_PREFIX}:${canvasId}:chunk:${i}:${j}`;
    await client.set(key, Buffer.from(data.buffer));
  }
}

export default RedisHeatmap; 