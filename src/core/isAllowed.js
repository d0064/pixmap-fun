/*
 * decide if IP is allowed
 * does proxycheck and check bans and whitelists
 */
import { getIPv6Subnet } from '../utils/ip';
import whois from '../utils/whois';
import ProxyCheck from '../utils/ProxyCheck';
import { IPInfo } from '../data/sql';
import { isIPBanned } from '../data/sql/Ban';
import { isWhitelisted } from '../data/sql/Whitelist';
import {
  cacheAllowed,
  getCacheAllowed,
  cacheAllowedWithDetails,
  getCacheAllowedWithDetails,
} from '../data/redis/isAllowedCache';
import { proxyLogger as logger } from './logger';
import ASocksBlocker from './ASocksBlocker';

import { USE_PROXYCHECK, PROXYCHECK_KEY } from './config';

// checker for IP address validity (proxy or vpn or not)
let checker = () => ({ allowed: true, status: 0, pcheck: 'dummy' });
// checker for mail address (disposable or not)
let mailChecker = () => false;

if (USE_PROXYCHECK && PROXYCHECK_KEY) {
  const pc = new ProxyCheck(PROXYCHECK_KEY, logger);
  checker = pc.checkIp;
  mailChecker = pc.checkEmail;
}

/*
 * save information of ip into database
 */
async function saveIPInfo(ip, whoisRet, allowed, info) {
  try {
    await IPInfo.upsert({
      ...whoisRet,
      ip,
      proxy: allowed,
      pcheck: info,
    });
  } catch (error) {
    logger.error(`Error whois for ${ip}: ${error.message}`);
  }
}

/*
 * create detailed proxy information object
 */
function createProxyDetails(status, pcheck, detectionMethod = 'Unknown') {
  if (status <= 0) return null;
  
  const details = {
    detectionMethod,
    status,
    timestamp: new Date().toISOString(),
  };
  
  if (pcheck) {
    if (pcheck.startsWith('asocks:')) {
      const score = pcheck.split(':')[1];
      details.type = 'ASOCKS Residential Proxy';
      details.provider = 'ASOCKS';
      details.confidence = parseInt(score, 10);
      details.detectionMethod = 'ASOCKS Pattern Analysis';
      details.description = `Detected as ASOCKS residential proxy service with confidence score ${score}`;
    } else if (pcheck.startsWith('asocks-suspect:')) {
      const score = pcheck.split(':')[1];
      details.type = 'Suspected ASOCKS Proxy';
      details.provider = 'ASOCKS (Suspected)';
      details.confidence = parseInt(score, 10);
      details.detectionMethod = 'ASOCKS Pattern Analysis';
      details.description = `Suspected ASOCKS proxy service with confidence score ${score}`;
    } else if (pcheck === 'wl') {
      details.type = 'Whitelisted';
      details.detectionMethod = 'Whitelist';
      details.description = 'IP is whitelisted and allowed';
    } else if (pcheck === 'bl') {
      details.type = 'Blacklisted';
      details.detectionMethod = 'Blacklist';
      details.description = 'IP is blacklisted and banned';
    } else if (pcheck.includes(',')) {
      // ProxyCheck.io format: "type,city"
      const [type, city] = pcheck.split(',');
      details.type = type || 'Unknown Proxy';
      details.location = city || 'Unknown';
      details.detectionMethod = 'ProxyCheck.io';
      
      // Determine provider and description based on type
      if (type.toLowerCase().includes('vpn')) {
        details.provider = 'VPN Service';
        details.description = `VPN connection detected${city ? ` from ${city}` : ''}`;
      } else if (type.toLowerCase().includes('tor')) {
        details.provider = 'Tor Network';
        details.description = `Tor exit node detected${city ? ` in ${city}` : ''}`;
      } else if (type.toLowerCase().includes('datacenter')) {
        details.provider = 'Data Center';
        details.description = `Data center proxy detected${city ? ` in ${city}` : ''}`;
      } else if (type.toLowerCase().includes('residential')) {
        details.provider = 'Residential Proxy';
        details.description = `Residential proxy detected${city ? ` in ${city}` : ''}`;
      } else {
        details.provider = 'Unknown';
        details.description = `Proxy detected (${type})${city ? ` in ${city}` : ''}`;
      }
    } else {
      details.type = 'Unknown Proxy';
      details.provider = 'Unknown';
      details.description = 'Proxy detected by unknown method';
    }
  }
  
  return details;
}

/*
 * execute proxycheck and blacklist whitelist check
 * Enhanced with ASOCKS detection
 * @param f proxycheck function
 * @param ip full ip
 * @param ipKey
 * @param headers request headers for behavioral analysis
 * @return [ allowed, status, pcheck, details, caPromise]
 */
async function checkPCAndLists(f, ip, ipKey, headers = {}) {
  let allowed = true;
  let status = -2;
  let pcheck = null;
  let details = null;

  try {
    if (await isWhitelisted(ipKey)) {
      allowed = true;
      pcheck = 'wl';
      status = -1;
      details = createProxyDetails(status, pcheck, 'Whitelist');
    } else if (await isIPBanned(ipKey)) {
      allowed = false;
      pcheck = 'bl';
      status = 2;
      details = createProxyDetails(status, pcheck, 'Blacklist');
    } else {
      // Check ASOCKS first (faster than external proxy check)
      const asocksResult = await ASocksBlocker.detectASocks(ip, headers);
      
      if (asocksResult.isASocks && asocksResult.score >= 75) {
        // High confidence ASOCKS detection - auto ban
        await ASocksBlocker.autobanASocks(ip, asocksResult);
        allowed = false;
        pcheck = `asocks:${asocksResult.score}`;
        status = 2; // banned
        details = createProxyDetails(status, pcheck, 'ASOCKS Detection');
        logger.warn(`ASOCKS auto-banned ${ip}: score ${asocksResult.score}`);
      } else if (asocksResult.isASocks) {
        // Medium confidence - mark as proxy but don't auto-ban
        allowed = false;
        pcheck = `asocks-suspect:${asocksResult.score}`;
        status = 1; // proxy
        details = createProxyDetails(status, pcheck, 'ASOCKS Detection');
        logger.info(`ASOCKS suspected ${ip}: score ${asocksResult.score}`);
      } else {
        // Not ASOCKS, proceed with normal proxy check
        const res = await f(ip);
        status = res.status;
        allowed = res.allowed;
        pcheck = res.pcheck;
        details = createProxyDetails(status, pcheck, 'ProxyCheck.io');
      }
    }
  } catch (err) {
    logger.error(`Error checkAllowed for ${ip}: ${err.message}`);
  }

  const caPromise = cacheAllowedWithDetails(ipKey, status, details);
  return [allowed, status, pcheck, details, caPromise];
}

/*
 * execute proxycheck and whois and save result into cache
 * @param f function for checking if proxy
 * @param ip IP to check
 * @param headers request headers for behavioral analysis
 * @return checkifAllowed return
 */
async function withoutCache(f, ip, ipKey, headers = {}) {
  const [
    [allowed, status, pcheck, details, caPromise],
    whoisRet,
  ] = await Promise.all([
    checkPCAndLists(f, ip, ipKey, headers),
    whois(ip),
  ]);

  await Promise.all([
    caPromise,
    saveIPInfo(ipKey, whoisRet, status, pcheck),
  ]);

  return {
    allowed,
    status,
    details,
  };
}

/*
 * Array of running ip checks
 * [
 *   [ipKey, promise],
 *   [ipKey2, promise2],
 *   ...
 * ]
 */
const checking = [];
/*
 * Execute proxycheck and whois and save result into cache
 * If IP is already getting checked, reuse its request
 * @param ip ip to check
 * @param headers request headers for behavioral analysis
 * @return checkIfAllowed return
 */
async function withoutCacheButReUse(f, ip, ipKey, headers = {}) {
  const runReq = checking.find((q) => q[0] === ipKey);
  if (runReq) {
    return runReq[1];
  }
  const promise = withoutCache(f, ip, ipKey, headers);
  checking.push([ipKey, promise]);

  const result = await promise;
  checking.splice(
    checking.findIndex((q) => q[0] === ipKey),
    1,
  );
  return result;
}

/*
 * execute proxycheck, don't wait, return cache if exists or
 * status -2 if currently checking
 * @param f function for checking if proxy
 * @param ip IP to check
 * @param headers request headers for behavioral analysis
 * @return Object as in checkIfAllowed
 * @return true if proxy or blacklisted, false if not or whitelisted
 */
async function withCache(f, ip, ipKey, headers = {}) {
  const runReq = checking.find((q) => q[0] === ipKey);

  if (!runReq) {
    const cache = await getCacheAllowedWithDetails(ipKey);
    if (cache) {
      return cache;
    }
    withoutCacheButReUse(f, ip, ipKey, headers);
  }

  return {
    allowed: true,
    status: -2,
    details: null,
  };
}

/*
 * check if ip is allowed
 * @param ip IP
 * @param disableCache if we fetch result from cache
 * @param headers request headers for behavioral analysis (optional)
 * @return Promise {
 *     allowed: boolean if allowed to use site
 * ,   status:  -2: not yet checked
 *              -1: whitelisted
 *              0: allowed, no proxy
 *              1  is proxy
 *              2: is banned
 *              3: is rangebanned
 *              4: invalid ip
 *     details: object with detailed proxy information (if proxy detected)
 *   }
 */
export default function checkIfAllowed(ip, disableCache = false, headers = {}) {
  if (!ip || ip === '0.0.0.1') {
    return {
      allowed: false,
      status: 4,
      details: null,
    };
  }
  const ipKey = getIPv6Subnet(ip);

  if (disableCache) {
    return withoutCacheButReUse(checker, ip, ipKey, headers);
  }
  return withCache(checker, ip, ipKey, headers);
}

/*
 * check if email is disposable
 * @param email
 * @return Promise
 *   null: some error occurred
 *   false: legit provider
 *   true: disposable
 */
export function checkIfMailDisposable(email) {
  return mailChecker(email);
}
