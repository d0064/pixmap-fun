/*
 * set CORS Headers
 */
import { CORS_HOSTS } from '../core/config';
import logger from '../core/logger';

export default (req, res, next) => {
  if (!CORS_HOSTS || !req.headers.origin) {
    next();
    return;
  }
  const { origin } = req.headers;
  logger.info(`CORS check for origin: ${origin}`);

  const host = origin.slice(origin.indexOf('//') + 2);
  logger.info(`Extracted host: ${host}`);
  logger.info(`CORS_HOSTS: ${JSON.stringify(CORS_HOSTS)}`);

  /*
   * form .domain.tld will accept both domain.tld and x.domain.tld
   */
  const isAllowed = CORS_HOSTS.some((c) => {
    const matches = c === host || (c.startsWith('.') && (host.endsWith(c) || host === c.slice(1)));
    logger.info(`Checking ${c} against ${host}: ${matches}`);
    return matches;
  });

  logger.info(`Is allowed: ${isAllowed}`);

  if (!isAllowed) {
    next();
    return;
  }

  const corsHeaders = {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Credentials': 'true',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  };

  res.set(corsHeaders);

  if (req.method === 'OPTIONS') {
    res.sendStatus(200);
    return;
  }
  next();
};
