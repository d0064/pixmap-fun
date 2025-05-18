/*
 * Entrypoint for main server script
 */

import url from 'url';
import compression from 'compression';
import express from 'express';
import http from 'http';
import path from 'path';
import multer from 'multer';

import forceGC from './core/forceGC';
import logger from './core/logger';
import rankings from './core/Ranks';
import sequelize from './data/sql/sequelize';
import { connect as connectRedis } from './data/redis/client';
import routes from './routes';
import chatProvider from './core/ChatProvider';
import rpgEvent from './core/RpgEvent';
import canvasCleaner from './core/CanvasCleaner';
import userRoutes from './routes/user';
import idbaninfo from './routes/api/idbaninfo';

import socketEvents from './socket/socketEvents';
import SocketServer from './socket/SocketServer';
import APISocketServer from './socket/APISocketServer';

import {
  PORT, HOST, HOURLY_EVENT,
} from './core/config';
import { SECOND } from './core/constants';

import startAllCanvasLoops from './core/tileserver';
import { RegUser, Faction, FactionInvite } from './data/sql';
import { validateName } from './utils/validation';

const app = express();
app.disable('x-powered-by');


// Call Garbage Collector every 30 seconds
setInterval(forceGC, 10 * 60 * SECOND);

// create http server
const server = http.createServer(app);

//
// websockets
// -----------------------------------------------------------------------------
const usersocket = new SocketServer();
const apisocket = new APISocketServer();
async function wsupgrade(request, socket, head) {
  const { pathname } = url.parse(request.url);
  try {
    if (pathname === '/ws') {
      await usersocket.handleUpgrade(request, socket, head);
    } else if (pathname === '/mcws') {
      apisocket.handleUpgrade(request, socket, head);
    } else {
      socket.write('HTTP/1.1 404 Not found\r\n\r\n');
      socket.destroy();
    }
  } catch (err) {
    logger.error(`WebSocket upgrade error: ${err.message}`);
    socket.write('HTTP/1.1 503 Service Unavailable\r\n\r\n');
    socket.destroy();
  }
}
server.on('upgrade', wsupgrade);

/*
 * use gzip compression for following calls
 * level from -1 (default, 6) to 0 (no) from 1 (fastest) to 9 (best)
 *
 * Set custom filter to make sure that .bmp files get compressed
 */
app.use(compression({
  level: 3,
  filter: (req, res) => {
    if (res.getHeader('Content-Type') === 'application/octet-stream') {
      return true;
    }
    return compression.filter(req, res);
  },
}));

const storage = multer.diskStorage({
  destination: function(req, file, cb) {
    cb(null, path.join(__dirname, '../public/factions'));
  },
  filename: function(req, file, cb) {
    var uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, 'faction-' + uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({
  storage: storage,
  limits: { fileSize: 1024 * 1024 }, // 1MB
  fileFilter: function(req, file, cb) {
    var filetypes = /jpeg|jpg|png/;
    var extname = filetypes.test(path.extname(file.originalname).toLowerCase());
    var mimetype = filetypes.test(file.mimetype);
    if (extname && mimetype) {
      return cb(null, true);
    }
    cb(new Error('Only .png, .jpg and .jpeg format allowed!'));
  }
});

app.post('/api/factions', upload.single('flag'), function(req, res) {
  try {
    var user = req.user;
    if (!user || !user.regUser) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    RegUser.findOne({
      where: { id: user.regUser.id },
      attributes: ['totalPixels']
    }).then(function(userPixels) {
      if (userPixels.totalPixels < 200000) {
        return res.status(403).json({ error: 'Need 200,000 pixels to create faction' });
      }

      if (!validateName(req.body.name) || req.body.name.length < 3 || req.body.name.length > 20) {
        return res.status(400).json({ error: 'Invalid faction name' });
      }

      if (user.regUser.factionId) {
        return res.status(400).json({ error: 'Already in a faction' });
      }

      sequelize.transaction(function(t) {
        return Faction.create({
          name: req.body.name,
          description: req.body.description || null,
          flagPath: req.file ? req.file.filename : null
        }, { transaction: t }).then(function(newFaction) {
          return RegUser.update({
            factionId: newFaction.id,
            factionRole: 'leader',
            factionJoinedAt: new Date()
          }, {
            where: { id: user.regUser.id },
            transaction: t
          }).then(function() {
            return newFaction;
          });
        });
      }).then(function(faction) {
        res.json(faction);
      }).catch(function(error) {
        console.error('Faction creation error:', error);
        res.status(500).json({ error: 'Failed to create faction' });
      });
    });
  } catch (error) {
    console.error('Faction creation error:', error);
    res.status(500).json({ error: 'Failed to create faction' });
  }
});

app.use('/public/factions', express.static(path.join(__dirname, '../public/factions')));

app.use(routes);
app.use('/api/user', userRoutes);
app.use('/api/idbaninfo', idbaninfo);

//
// ip config
// -----------------------------------------------------------------------------
// connect to redis
connectRedis()
  .then(async () => {
    chatProvider.initialize();
    startAllCanvasLoops();
    usersocket.initialize();
    apisocket.initialize();
    canvasCleaner.initialize();
    // start http server
    const startServer = () => {
      server.listen(PORT, HOST, () => {
        console.log(`Factions server listening on ${HOST}:${PORT}`);
      });
    };
    startServer();
    // catch errors of server
    server.on('error', (e) => {
      logger.error(
        `HTTP Server Error ${e.code} occurred, trying again in 5s...`,
      );
      setTimeout(() => {
        server.close();
        startServer();
      }, 5000);
    });
  })
  .then(async () => {
    await socketEvents.initialize();
  })
  .then(async () => {
    /*
     * initializers that rely on the cluster being fully established
     * i.e. to know if it is the shard that runs the event
     */
    if (socketEvents.isCluster && socketEvents.amIImportant()) {
      logger.info('I am the main shard');
    }
    await rankings.initialize();
    if (HOURLY_EVENT) {
      rpgEvent.initialize();
    }
  });
