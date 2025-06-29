/**
 * basic mod api
 * is used by ../components/Modtools
 *
 */

import express from 'express';
import multer from 'multer';
import WebSocket from 'ws';

import CanvasCleaner from '../../core/CanvasCleaner';
import chatProvider from '../../core/ChatProvider';
import { getIPFromRequest } from '../../utils/ip';
import { escapeMd } from '../../core/utils';
import logger, { modtoolsLogger } from '../../core/logger';
import {
  executeIPAction,
  executeIIDAction,
  executeImageAction,
  executeProtAction,
  executeRollback,
  executeCleanerAction,
  executeWatchAction,
  getModList,
  removeMod,
  makeMod,
  executeIDAction,
  getUserFlags, 
  getIIDsById,
  getIdsByIID,
} from '../../core/adminfunctions';
import ipIntelligence from '../../core/IPIntelligence';
import userCorrelation from '../../core/UserCorrelation';
import { getIIDofIP, getIPofIID } from '../../data/sql/IPInfo';
import { usersocket as socketServer } from '../../server';

const router = express.Router();

/*
 * multer middleware for getting POST parameters
 * into req.file (if file) and req.body for text
 */
router.use(express.urlencoded({ extended: true }));
const upload = multer({
  limits: {
    fileSize: 5 * 1024 * 1024,
  },
});


/*
 * make sure User is logged in and mod or mod
 */
router.use(async (req, res, next) => {
  const ip = getIPFromRequest(req);
  if (!req.user) {
    logger.warn(
      `MODTOOLS: ${ip} tried to access modtools without login`,
    );
    const { t } = req.ttag;
    res.status(403).send(t`You are not logged in`);
    return;
  }
  /*
   * 1 = Admin
   * 2 = Mod
   */
  if (!req.user.userlvl) {
    logger.warn(
      `MODTOOLS: ${ip} / ${req.user.id} tried to access modtools`,
    );
    const { t } = req.ttag;
    res.status(403).send(t`You are not allowed to access this page`);
    return;
  }

  next();
});


/*
 * Post for mod + admin
 */
router.post('/', upload.single('image'), async (req, res, next) => {
  const aLogger = (text) => {
    const timeString = new Date().toLocaleTimeString();
    const logText = `@[${escapeMd(req.user.regUser.name)}](${req.user.id}) ${text}`;
    modtoolsLogger.info(
      `${timeString} | MODTOOLS> ${logText}`,
    );
    chatProvider.broadcastChatMessage(
      'info',
      logText,
      chatProvider.enChannelId,
      chatProvider.infoUserId,
    );
  };

  const bLogger = (text) => {
    logger.info(`IID> ${req.user.regUser.name}[${req.user.id}]> ${text}`);
  };

  try {
    // Connection tracking endpoint
    if (req.body.connectionaction) {
      const { connectionaction: type, value } = req.body;
      if (!value) {
        res.status(400).send('No value provided');
        return;
      }

      let count;
      switch (type) {
        case 'ip':
          count = socketServer.getConnectionsByIP(value);
          res.status(200).send(`IP ${value} has ${count} active connections`);
          break;
        
        case 'id':
          // First get the IID for this user ID
          const userId = parseInt(value, 10);
          if (Number.isNaN(userId)) {
            res.status(400).send('Invalid user ID');
            return;
          }
          // Get the IP for this user ID from the socket server
          const userIPs = Array.from(socketServer.connectionsByID.get(userId) || [])
            .map(ws => ws.user.ip);
          if (userIPs.length === 0) {
            res.status(404).send('No active connections found for this user ID');
            return;
          }
          // Get IIDs for all IPs
          const iids = await Promise.all(userIPs.map(ip => getIIDofIP(ip)));
          const validIids = iids.filter(iid => iid);
          if (validIids.length === 0) {
            res.status(404).send('No IIDs found for this user ID');
            return;
          }
          // Get total connections across all IIDs
          count = validIids.reduce((total, iid) => total + socketServer.getConnectionsByIID(iid), 0);
          res.status(200).send(`User ID ${value} has ${count} active connections across ${validIids.length} IIDs`);
          break;
        
        case 'iid':
          // First get the IP for this IID
          const ip = await getIPofIID(value);
          if (!ip) {
            res.status(404).send('No IP found for this IID');
            return;
          }
          count = socketServer.getConnectionsByIP(ip);
          res.status(200).send(`IID ${value} (IP: ${ip}) has ${count} active connections`);
          break;
        
        default:
          res.status(400).send('Invalid type. Use ip, id, or iid');
      }
      return;
    }

    // New enhanced IP intelligence endpoint
    if (req.body.ipintel) {
      const ip = req.body.ip;
      if (!ip) {
        res.status(400).send('No IP provided');
        return;
      }
      const info = await ipIntelligence.getEnhancedIPInfo(ip);
      res.status(200).json(info);
      return;
    }

    // New proxy quality check endpoint
    if (req.body.proxyquality) {
      const ip = req.body.ip;
      if (!ip) {
        res.status(400).send('No IP provided');
        return;
      }

      try {
        const results = await Promise.all([
          // Primary providers
          fetch(`http://proxycheck.io/v2/${ip}?risk=1&vpn=1&asn=1&port=1&seen=1&days=7`)
            .then(async (r) => {
              if (!r.ok) {
                const text = await r.text();
                throw new Error(`ProxyCheck.io error: ${text}`);
              }
              return r.json();
            })
            .catch((err) => ({ 
              status: 'error', 
              message: err.message || 'ProxyCheck.io failed',
              proxy: 'unknown',
              type: 'error'
            })),
          fetch(`http://ip-api.com/json/${ip}?fields=status,message,country,countryCode,region,regionName,city,zip,lat,lon,timezone,isp,org,as,asname,reverse,mobile,proxy,hosting`)
            .then(async (r) => {
              if (!r.ok) {
                const text = await r.text();
                throw new Error(`IP-API.com error: ${text}`);
              }
              return r.json();
            })
            .catch((err) => ({ 
              status: 'fail', 
              message: err.message || 'IP-API.com failed',
              proxy: false
            })),
          fetch(`http://ipapi.co/${ip}/json/`)
            .then(async (r) => {
              if (!r.ok) {
                const text = await r.text();
                throw new Error(`IP-API.co error: ${text}`);
              }
              return r.json();
            })
            .catch((err) => ({ 
              proxy: false, 
              vpn: false, 
              message: err.message || 'IP-API.co failed'
            })),
          // Additional providers with deep analysis
          fetch(`https://ipqualityscore.com/api/json/ip/${ip}?strictness=1&allow_public_access_points=true&fast=true&lighter_penalties=true&mobile=true`)
            .then(async (r) => {
              if (!r.ok) {
                const text = await r.text();
                throw new Error(`IPQualityScore error: ${text}`);
              }
              return r.json();
            })
            .catch((err) => ({ 
              success: false,
              message: err.message || 'IPQualityScore failed',
              proxy: false
            })),
          fetch(`https://ipinfo.io/${ip}/json?token=${process.env.IPINFO_TOKEN || ''}`)
            .then(async (r) => {
              if (!r.ok) {
                const text = await r.text();
                throw new Error(`IPInfo.io error: ${text}`);
              }
              return r.json();
            })
            .catch((err) => ({ 
              error: true,
              message: err.message || 'IPInfo.io failed'
            })),
          fetch(`https://ipwhois.app/json/${ip}?objects=connection,timezone,security`)
            .then(async (r) => {
              if (!r.ok) {
                const text = await r.text();
                throw new Error(`IPWhois error: ${text}`);
              }
              return r.json();
            })
            .catch((err) => ({ 
              success: false,
              message: err.message || 'IPWhois failed'
            })),
          // Additional deep analysis providers
          fetch(`https://api.abuseipdb.com/api/v2/check?ipAddress=${ip}&maxAgeInDays=90`, {
            headers: {
              'Key': process.env.ABUSEIPDB_KEY || '',
              'Accept': 'application/json',
            }
          })
            .then(async (r) => {
              if (!r.ok) {
                const text = await r.text();
                throw new Error(`AbuseIPDB error: ${text}`);
              }
              return r.json();
            })
            .catch((err) => ({ 
              success: false,
              message: err.message || 'AbuseIPDB failed'
            }))
        ]);
        
        const quality = {
          providers: results.length,
          proxycheck: results[0][ip] || { proxy: 'no', type: 'unknown' },
          ip_api: results[1] || { status: 'fail' },
          ipapi: results[2] || { proxy: false, vpn: false },
          ipqualityscore: results[3] || { success: false },
          ipinfo: results[4] || { error: true },
          ipwhois: results[5] || { success: false },
          abuseipdb: results[6] || { success: false }
        };

        // Deep analysis classification
        const classification = {
          isResidential: false,
          isDatacenter: false,
          isMobile: false,
          isHosting: false,
          isVPN: false,
          isTor: false,
          isProxy: false,
          isPublicProxy: false,
          isPrivateProxy: false,
          isOrganization: false,
          abuseScore: 0,
          riskLevel: 'low',
          proxyType: 'none',
          details: []
        };

        // Analyze ProxyCheck.io data
        if (quality.proxycheck.proxy === 'yes') {
          classification.isProxy = true;
          if (quality.proxycheck.type) {
            const type = quality.proxycheck.type.toLowerCase();
            classification.proxyType = type;
            if (type.includes('vpn')) classification.isVPN = true;
            if (type.includes('tor')) classification.isTor = true;
            if (type.includes('hosting')) classification.isHosting = true;
            if (type.includes('residential')) classification.isResidential = true;
            if (type.includes('datacenter')) classification.isDatacenter = true;
            if (type.includes('mobile')) classification.isMobile = true;
          }
        }

        // Analyze IP-API.com data
        if (quality.ip_api.status === 'success') {
          if (quality.ip_api.proxy) classification.isProxy = true;
          if (quality.ip_api.hosting) classification.isHosting = true;
          if (quality.ip_api.mobile) classification.isMobile = true;
          if (quality.ip_api.org && !quality.ip_api.org.toLowerCase().includes('isp')) {
            classification.isOrganization = true;
          }
        }

        // Analyze IPQualityScore data
        if (quality.ipqualityscore.success) {
          if (quality.ipqualityscore.proxy) classification.isProxy = true;
          if (quality.ipqualityscore.vpn) classification.isVPN = true;
          if (quality.ipqualityscore.tor) classification.isTor = true;
          if (quality.ipqualityscore.mobile) classification.isMobile = true;
          if (quality.ipqualityscore.risk_score > 0.7) {
            classification.abuseScore += quality.ipqualityscore.risk_score * 100;
          }
        }

        // Analyze IPInfo.io data
        if (!quality.ipinfo.error) {
          if (quality.ipinfo.privacy?.proxy) classification.isProxy = true;
          if (quality.ipinfo.privacy?.vpn) classification.isVPN = true;
          if (quality.ipinfo.privacy?.tor) classification.isTor = true;
          if (quality.ipinfo.company?.type === 'hosting') classification.isHosting = true;
          if (quality.ipinfo.company?.type === 'isp') classification.isResidential = true;
        }

        // Analyze IPWhois data
        if (quality.ipwhois.success) {
          if (quality.ipwhois.type === 'hosting') classification.isHosting = true;
          if (quality.ipwhois.connection?.isp?.toLowerCase().includes('mobile')) {
            classification.isMobile = true;
          }
          if (quality.ipwhois.connection?.isp?.toLowerCase().includes('proxy')) {
            classification.isProxy = true;
            if (quality.ipwhois.connection.isp.toLowerCase().includes('public')) {
              classification.isPublicProxy = true;
            } else {
              classification.isPrivateProxy = true;
            }
          }
        }

        // Analyze AbuseIPDB data
        if (quality.abuseipdb.success) {
          classification.abuseScore += quality.abuseipdb.data.abuseConfidenceScore;
        }

        // Calculate risk level based on all factors
        let riskScore = 0;
        if (classification.isProxy) riskScore += 30;
        if (classification.isVPN) riskScore += 20;
        if (classification.isTor) riskScore += 25;
        if (classification.isPublicProxy) riskScore += 15;
        if (classification.isHosting) riskScore += 10;
        if (classification.abuseScore > 50) riskScore += 20;

        // Determine risk level
        if (riskScore >= 80) classification.riskLevel = 'critical';
        else if (riskScore >= 60) classification.riskLevel = 'high';
        else if (riskScore >= 40) classification.riskLevel = 'medium';
        else if (riskScore >= 20) classification.riskLevel = 'low';
        else classification.riskLevel = 'minimal';

        // Add classification details
        if (classification.isProxy) {
          classification.details.push('Proxy detected');
          if (classification.isPublicProxy) classification.details.push('Public proxy service');
          if (classification.isPrivateProxy) classification.details.push('Private proxy service');
        }
        if (classification.isVPN) classification.details.push('VPN detected');
        if (classification.isTor) classification.details.push('Tor exit node');
        if (classification.isResidential) classification.details.push('Residential IP');
        if (classification.isDatacenter) classification.details.push('Datacenter IP');
        if (classification.isHosting) classification.details.push('Hosting provider');
        if (classification.isMobile) classification.details.push('Mobile carrier');
        if (classification.isOrganization) classification.details.push('Organization network');
        if (classification.abuseScore > 0) {
          classification.details.push(`Abuse score: ${classification.abuseScore.toFixed(1)}%`);
        }

        // Add classification to quality object
        quality.classification = classification;
        
        // Calculate comprehensive danger score
        let dangerScore = 0;
        let totalWeight = 0;
        
        // ProxyCheck.io (weight: 3)
        if (quality.proxycheck.proxy === 'yes') {
          dangerScore += 3;
          if (quality.proxycheck.type) {
            switch(quality.proxycheck.type.toLowerCase()) {
              case 'vpn': dangerScore += 1; break;
              case 'tor': dangerScore += 2; break;
              case 'hosting': dangerScore += 0.5; break;
              case 'residential': dangerScore += 0.3; break;
              case 'datacenter': dangerScore += 0.7; break;
            }
          }
        }
        totalWeight += 3;
        
        // IP-API.com (weight: 2)
        if (quality.ip_api.status === 'success') {
          if (quality.ip_api.proxy) dangerScore += 2;
          if (quality.ip_api.hosting) dangerScore += 0.5;
          if (quality.ip_api.mobile) dangerScore += 0.3;
        }
        totalWeight += 2;
        
        // IP-API.co (weight: 2)
        if (quality.ipapi.proxy) dangerScore += 2;
        if (quality.ipapi.vpn) dangerScore += 1;
        totalWeight += 2;
        
        // IPQualityScore (weight: 2)
        if (quality.ipqualityscore.success) {
          if (quality.ipqualityscore.proxy) dangerScore += 2;
          if (quality.ipqualityscore.vpn) dangerScore += 1;
          if (quality.ipqualityscore.tor) dangerScore += 2;
          if (quality.ipqualityscore.risk_score > 0.7) dangerScore += 1;
        }
        totalWeight += 2;
        
        // IPInfo.io (weight: 1)
        if (!quality.ipinfo.error) {
          if (quality.ipinfo.privacy?.proxy) dangerScore += 1;
          if (quality.ipinfo.privacy?.vpn) dangerScore += 0.5;
          if (quality.ipinfo.privacy?.tor) dangerScore += 1;
        }
        totalWeight += 1;
        
        // IPWhois (weight: 1)
        if (quality.ipwhois.success) {
          if (quality.ipwhois.type === 'hosting') dangerScore += 0.5;
          if (quality.ipwhois.connection?.isp?.toLowerCase().includes('proxy')) dangerScore += 1;
        }
        totalWeight += 1;
        
        // Calculate final scores
        quality.dangerScore = (dangerScore / totalWeight) * 100;
        quality.overall = 100 - quality.dangerScore; // Convert danger score to safety score
        
        // Add error messages if any provider failed
        quality.errors = [];
        if (quality.proxycheck.message) quality.errors.push(quality.proxycheck.message);
        if (quality.ip_api.message) quality.errors.push(quality.ip_api.message);
        if (quality.ipapi.message) quality.errors.push(quality.ipapi.message);
        if (quality.ipqualityscore.message) quality.errors.push(quality.ipqualityscore.message);
        if (quality.ipinfo.message) quality.errors.push(quality.ipinfo.message);
        if (quality.ipwhois.message) quality.errors.push(quality.ipwhois.message);
        if (quality.abuseipdb.message) quality.errors.push(quality.abuseipdb.message);
        
        res.status(200).json(quality);
      } catch (error) {
        res.status(500).json({
          error: 'Failed to check proxy quality',
          message: error.message,
          quality: {
            providers: 0,
            overall: 0,
            dangerScore: 100,
            errors: [error.message]
          }
        });
      }
      return;
    }

    // New user correlation endpoint
    if (req.body.usercorr) {
      const userId = parseInt(req.body.userId, 10);
      if (Number.isNaN(userId)) {
        res.status(400).send('Invalid user ID');
        return;
      }
      const info = await userCorrelation.getUserDevices(userId);
      if (!info) {
        res.status(404).send('User not found');
        return;
      }
      res.status(200).json(info);
      return;
    }

    // New bulk IP analysis endpoint
    if (req.body.bulkip) {
      const ips = req.body.ips.split('\n').map(ip => ip.trim()).filter(ip => ip);
      if (!ips.length) {
        res.status(400).send('No IPs provided');
        return;
      }
      const results = await Promise.all(ips.map(ip => ipIntelligence.getEnhancedIPInfo(ip)));
      res.status(200).json(results);
      return;
    }

    // New device tracking endpoint
    if (req.body.devices) {
      const iid = req.body.iid;
      if (!iid) {
        res.status(400).send('No IID provided');
        return;
      }
      const userId = await userCorrelation.getUserIdFromIID(iid);
      if (!userId) {
        res.status(404).send('User not found for this IID');
        return;
      }
      const info = await userCorrelation.getUserDevices(userId);
      res.status(200).json(info);
      return;
    }

    if (req.body.cleanerstat) {
      const ret = CanvasCleaner.reportStatus();
      res.status(200);
      res.json(ret);
      return;
    }
    if (req.body.cleanercancel) {
      const ret = CanvasCleaner.stop();
      res.status(200).send(ret);
      return;
    }
    if (req.body.watchaction) {
      const {
        watchaction, ulcoor, brcoor, time, iid, canvasid,
      } = req.body;
      const ret = await executeWatchAction(
        watchaction,
        ulcoor,
        brcoor,
        time,
        iid,
        canvasid,
      );
      res.status(200).json(ret);
      return;
    }
    if (req.body.iidaction) {
      const {
        iidaction, iid, reason, time,
      } = req.body;
      let ret;
      if (iidaction === 'banid' || iidaction === 'unbanid') {
        ret = await executeIDAction(
          iidaction,
          iid,
          reason,
          time,
          req.user.id,
          bLogger,
        );
      } else {
        ret = await executeIIDAction(
          iidaction,
          iid,
          reason,
          time,
          req.user.id,
          bLogger,
        );
      }
      res.status(200).send(ret);
      return;
    }
    if (req.body.cleaneraction) {
      const {
        cleaneraction, ulcoor, brcoor, canvasid, sourcecolor, targetcolor,
      } = req.body;
      const [ret, msg] = await executeCleanerAction(
        cleaneraction,
        ulcoor,
        brcoor,
        canvasid,
        aLogger,
        sourcecolor,
        targetcolor,
      );
      res.status(ret).send(msg);
      return;
    }
    if (req.body.imageaction) {
      const { imageaction, coords, canvasid } = req.body;
      const [ret, msg] = await executeImageAction(
        imageaction,
        req.file,
        coords,
        canvasid,
        aLogger,
      );
      res.status(ret).send(msg);
      return;
    }
    if (req.body.protaction) {
      const {
        protaction, ulcoor, brcoor, canvasid,
      } = req.body;
      const [ret, msg] = await executeProtAction(
        protaction,
        ulcoor,
        brcoor,
        canvasid,
        aLogger,
      );
      res.status(ret).send(msg);
      return;
    }
    if (req.body.rollback) {
      // rollback is date as YYYYMMdd
      const {
        rollback, ulcoor, brcoor, canvasid, rollbacktime,
      } = req.body;
      const [ret, msg] = await executeRollback(
        rollback,
        ulcoor,
        brcoor,
        canvasid,
        aLogger,
        (req.user.userlvl === 1),
        rollbacktime,
      );
      res.status(ret).send(msg);
      return;
    }
    if (req.body.getflags) {
      const idParam = req.body.userId || req.body.id;
      const parsed = parseInt(idParam, 10);
      if (Number.isNaN(parsed)) {
        res.status(400).send('Invalid user ID for flags');
        return;
      }
      try {
        const flags = await getUserFlags(parsed);
        res.status(200).json({ userId: parsed, flags });
      } catch (err) {
        res.status(500).send(`Error fetching flags: ${err.message}`);
      }
      return;
    }

    if (req.body.getIIDsById) {
      const idParam = req.body.userId || req.body.id;
      const parsed = parseInt(idParam, 10);
      if (Number.isNaN(parsed)) {
        res.status(400).send('Invalid user ID for IIDs lookup');
        return;
      }
      try {
        const iids = await getIIDsById(parsed);
        res.status(200).json({ userId: parsed, iids });
      } catch (err) {
        res.status(500).send('Error fetching IIDs: ' + err.message);
      }
      return;
    }

    if (req.body.getIdsByIID) {
      const iidParam = req.body.iid;
      if (!iidParam) {
        res.status(400).send('IID not provided');
        return;
      }
      try {
        const userIds = await getIdsByIID(iidParam);
        res.status(200).json({ iid: iidParam, userIds });
      } catch (err) {
        res.status(500).send('Error fetching user IDs: ' + err.message);
      }
      return;
    }
    
    if (req.body.makemod) {
      const ret = await makeMod(req.body.makemod);
      res.status(200);
      res.json(ret);
      return;
    }
    
    if (req.body.desktopscreenshot) {
      const { target, targettype } = req.body;
      
      if (!target) {
        res.status(400).send('Target value required');
        return;
      }
      
      if (!['userid', 'iid'].includes(targettype)) {
        res.status(400).send('Target type must be userid or iid');
        return;
      }
      
      aLogger(`Requesting desktop screenshot from ${targettype}: ${target}`);
      
      try {
        let targetConnections = [];
        
        if (targettype === 'userid') {
          const userId = parseInt(target, 10);
          if (Number.isNaN(userId)) {
            res.status(400).send('Invalid user ID');
            return;
          }
          targetConnections = socketServer.findAllWsByUerId(userId);
        } else if (targettype === 'iid') {
          // Get IP from IID and find connections
          const { getIPofIID } = require('../../data/sql/IPInfo');
          const ip = await getIPofIID(target);
          if (!ip) {
            res.status(404).send('No IP found for this IID');
            return;
          }
          // Find all connections for this IP
          const it = socketServer.wss.clients.keys();
          let client = it.next();
          while (!client.done) {
            const ws = client.value;
            if (ws.readyState === WebSocket.OPEN && ws.user && ws.user.ip === ip) {
              targetConnections.push(ws);
            }
            client = it.next();
          }
        }
        
        if (targetConnections.length === 0) {
          res.status(404).send('No active connections found for target');
          return;
        }
        
        // Generate unique request ID
        const requestId = `screenshot_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
        
        // Store pending request (you might want to use Redis for this in production)
        if (!global.pendingScreenshotRequests) {
          global.pendingScreenshotRequests = new Map();
        }
        
        const requestTimeout = 30000; // 30 seconds
        
        // Create promise to wait for screenshot response
        const screenshotPromise = new Promise((resolve, reject) => {
          const timeoutId = setTimeout(() => {
            global.pendingScreenshotRequests.delete(requestId);
            reject(new Error('Screenshot request timed out'));
          }, requestTimeout);
          
          global.pendingScreenshotRequests.set(requestId, {
            resolve,
            reject,
            timeoutId,
            adminUserId: req.user.id,
            targetType: targettype,
            target: target,
            timestamp: Date.now()
          });
        });
        
        // Send screenshot request to all target connections
        const requestMessage = JSON.stringify({
          type: 'desktopScreenshotRequest',
          requestId: requestId,
          adminUser: req.user.regUser.name,
          adminId: req.user.id
        });
        
        let sentCount = 0;
        targetConnections.forEach((ws) => {
          try {
            if (ws.readyState === WebSocket.OPEN) {
              ws.send(requestMessage);
              sentCount++;
            }
          } catch (error) {
            logger.error(`Failed to send screenshot request to connection: ${error.message}`);
          }
        });
        
        if (sentCount === 0) {
          res.status(500).send('Failed to send screenshot request to any connections');
          return;
        }
        
        aLogger(`Sent desktop screenshot request to ${sentCount} connections for ${targettype}: ${target}`);
        
        try {
          // Wait for response
          const result = await screenshotPromise;
          res.status(200).json({
            status: 'success',
            message: 'Screenshot captured successfully',
            targetType: targettype,
            target: target,
            timestamp: result.timestamp,
            imageUrl: result.imageUrl,
            requestId: requestId
          });
        } catch (error) {
          res.status(408).json({
            status: 'timeout',
            message: error.message,
            targetType: targettype,
            target: target
          });
        }
        
      } catch (error) {
        logger.error(`Desktop screenshot error: ${error.message}`);
        res.status(500).send(`Error requesting screenshot: ${error.message}`);
      }
      return;
    }
    
    next();
  } catch (err) {
    next(err);
  }
});


/*
 * just admins past here, no Mods
 */
router.use(async (req, res, next) => {
  if (req.user.userlvl !== 1) {
    const { t } = req.ttag;
    res.status(403).send(t`Just admins can do that`);
    return;
  }
  next();
});

/*
 * Post just for admin
 */
router.post('/', async (req, res, next) => {
  const aLogger = (text) => {
    logger.info(`ADMIN> ${req.user.regUser.name}[${req.user.id}]> ${text}`);
  };

  try {
    if (req.body.ipaction) {
      const ret = await executeIPAction(
        req.body.ipaction,
        req.body.ip,
        aLogger,
      );
      res.status(200).send(ret);
      return;
    }
    if (req.body.modlist) {
      const ret = await getModList();
      res.status(200);
      res.json(ret);
      return;
    }
    if (req.body.remmod) {
      const ret = await removeMod(req.body.remmod);
      res.status(200).send(ret);
      return;
    }
    if (req.body.makemod) {
      const ret = await makeMod(req.body.makemod);
      res.status(200);
      res.json(ret);
      return;
    }
    next();
  } catch (err) {
    next(err);
  }
});

// Add endpoint for screenshot responses
router.post('/screenshot-response', upload.single('screenshot'), async (req, res) => {
  try {
    const { requestId, success, error } = req.body;
    
    if (!requestId) {
      res.status(400).send('Request ID required');
      return;
    }
    
    const pendingRequest = global.pendingScreenshotRequests?.get(requestId);
    if (!pendingRequest) {
      res.status(404).send('Request not found or expired');
      return;
    }
    
    // Clear timeout
    clearTimeout(pendingRequest.timeoutId);
    global.pendingScreenshotRequests.delete(requestId);
    
    if (success === 'true' && req.file) {
      // Convert uploaded file to base64 data URL for immediate display
      const imageBuffer = req.file.buffer;
      const imageBase64 = imageBuffer.toString('base64');
      const imageUrl = `data:${req.file.mimetype};base64,${imageBase64}`;
      
      logger.info(`Screenshot received for request ${requestId}, size: ${imageBuffer.length} bytes`);
      
      pendingRequest.resolve({
        success: true,
        timestamp: Date.now(),
        imageUrl: imageUrl,
        size: imageBuffer.length
      });
      
      res.status(200).send('Screenshot received successfully');
    } else {
      logger.warn(`Screenshot failed for request ${requestId}: ${error}`);
      pendingRequest.reject(new Error(error || 'Screenshot capture failed'));
      res.status(200).send('Screenshot failure acknowledged');
    }
    
  } catch (err) {
    logger.error(`Screenshot response error: ${err.message}`);
    res.status(500).send('Error processing screenshot response');
  }
});

router.use(async (req, res) => {
  res.status(400).send('Invalid request');
});

// eslint-disable-next-line no-unused-vars
router.use((err, req, res, next) => {
  res.status(400).send(err.message);
});

export default router;