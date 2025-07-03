import rateLimit from 'express-rate-limit';
import logger from '../core/logger';
import { getIPFromRequest } from '../utils/ip';

// Custom key generator that uses the existing IP extraction logic
const customKeyGenerator = (req) => {
  return getIPFromRequest(req);
};

// Rate limiter for 404 errors - more aggressive to prevent scanning
export const notFoundRateLimit = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 minute window
  max: 5, // limit each IP to 5 requests per windowMs for 404s
  keyGenerator: customKeyGenerator,
  message: {
    error: 'Too many requests to non-existent endpoints',
    retryAfter: 60
  },
  standardHeaders: true, // Return rate limit info in the `RateLimit-*` headers
  legacyHeaders: false, // Disable the `X-RateLimit-*` headers
  skip: (req) => {
    // Skip rate limiting for certain IPs if needed
    const ip = getIPFromRequest(req);
    // You can add whitelisted IPs here if needed
    return false;
  },
  onLimitReached: (req) => {
    const ip = getIPFromRequest(req);
    logger.warn(`404 Rate limit reached for IP: ${ip} on ${req.originalUrl}`);
  }
});

// General rate limiter for all requests
export const generalRateLimit = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 minute window
  max: 100, // limit each IP to 100 requests per windowMs
  keyGenerator: customKeyGenerator,
  message: {
    error: 'Too many requests',
    retryAfter: 60
  },
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => {
    const ip = getIPFromRequest(req);
    // Skip for known good endpoints or certain paths
    if (req.path.startsWith('/api/') || req.path.startsWith('/chunks/') || req.path.startsWith('/tiles/')) {
      return true; // These have their own rate limiting
    }
    return false;
  },
  onLimitReached: (req) => {
    const ip = getIPFromRequest(req);
    logger.warn(`General rate limit reached for IP: ${ip} on ${req.originalUrl}`);
  }
});

// Rate limiter specifically for API endpoints
export const apiRateLimit = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 minute window
  max: 30, // limit each IP to 30 API requests per minute
  keyGenerator: customKeyGenerator,
  message: {
    error: 'Too many API requests',
    retryAfter: 60
  },
  standardHeaders: true,
  legacyHeaders: false,
  onLimitReached: (req) => {
    const ip = getIPFromRequest(req);
    logger.warn(`API rate limit reached for IP: ${ip} on ${req.originalUrl}`);
  }
}); 