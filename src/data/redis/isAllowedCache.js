/*
 * cache allowed ips
 * used for proxychecker and banlist
 */

import client from './client';

export const PREFIX = 'isal';
export const DETAIL_PREFIX = 'isald'; // for detailed proxy info
const CACHE_DURATION = 14 * 24 * 3600;

export function cacheAllowed(ip, status) {
  const key = `${PREFIX}:${ip}`;
  const expires = (status !== -2) ? CACHE_DURATION : 3600;
  return client.set(key, status, {
    EX: expires,
  });
}

export function cacheAllowedWithDetails(ip, status, details) {
  const key = `${PREFIX}:${ip}`;
  const detailKey = `${DETAIL_PREFIX}:${ip}`;
  const expires = (status !== -2) ? CACHE_DURATION : 3600;
  
  const promises = [
    client.set(key, status, { EX: expires })
  ];
  
  if (details) {
    promises.push(
      client.set(detailKey, JSON.stringify(details), { EX: expires })
    );
  }
  
  return Promise.all(promises);
}

export async function getCacheAllowed(ip) {
  const key = `${PREFIX}:${ip}`;
  let cache = await client.get(key);
  if (!cache) {
    return null;
  }
  cache = parseInt(cache, 10);
  return {
    allowed: (cache <= 0),
    status: cache,
  };
}

export async function getCacheAllowedWithDetails(ip) {
  const key = `${PREFIX}:${ip}`;
  const detailKey = `${DETAIL_PREFIX}:${ip}`;
  
  const [cache, detailCache] = await Promise.all([
    client.get(key),
    client.get(detailKey)
  ]);
  
  if (!cache) {
    return null;
  }
  
  const status = parseInt(cache, 10);
  let details = null;
  
  if (detailCache) {
    try {
      details = JSON.parse(detailCache);
    } catch (e) {
      // ignore parse errors
    }
  }
  
  return {
    allowed: (status <= 0),
    status,
    details,
  };
}

export function cleanCacheForIP(ip) {
  const key = `${PREFIX}:${ip}`;
  const detailKey = `${DETAIL_PREFIX}:${ip}`;
  return Promise.all([
    client.del(key),
    client.del(detailKey)
  ]);
}
