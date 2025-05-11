/*
 * Factions server script
 */

const express = require('express');
const multer = require('multer');
const path = require('path');
const cors = require('cors');
const mysql = require('mysql2/promise');
const fetch = require('node-fetch');

// Create MySQL connection pool with correct credentials
const pool = mysql.createPool({
  host: 'localhost',
  user: 'pterodactyl',
  password: 'yourPassword',
  database: 'panel',
  waitForConnections: true,
  connectionLimit: 10
});

const app = express();
app.use(express.json());
app.use(cors({
  origin: ['https://pixmap.fun', 'http://localhost:3000'],
  credentials: true
}));

// Configure multer for flag uploads
const storage = multer.diskStorage({
  destination: function(req, file, cb) {
    cb(null, path.join(__dirname, '../public/factions'));
  },
  filename: function(req, file, cb) {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, 'faction-' + uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 1024 * 1024 }, // 1MB
  fileFilter: function(req, file, cb) {
    const filetypes = /jpeg|jpg|png/;
    const extname = filetypes.test(path.extname(file.originalname).toLowerCase());
    const mimetype = filetypes.test(file.mimetype);
    if (extname && mimetype) {
      return cb(null, true);
    }
    cb(new Error('Only .png, .jpg and .jpeg format allowed!'));
  }
});

// Basic name validation
function validateName(name) {
  if (!name || typeof name !== 'string') return false;
  return /^[A-Za-z0-9]{3,20}$/.test(name);
}

// Test endpoint
app.get('/api/factions/test', async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT COUNT(*) as count FROM Users WHERE factionId IS NOT NULL');
    res.json({ 
      message: 'Factions server is running',
      factionsCount: rows[0].count
    });
  } catch (error) {
    res.status(500).json({ error: 'Database error' });
      }
    });

app.post('/api/factions', upload.single('flag'), async (req, res) => {
  try {
    // Fetch user data to check if logged in and get total pixels
    const userResponse = await fetch('https://pixmap.fun/api/me');
    const userData = await userResponse.json();

    // Check if the user is logged in
    if (userData.id === 0) {
      return res.status(401).json({ error: 'Unauthorized: User not logged in' });
    }

    // Check if the user has enough pixels
    if (userData.totalPixels < 200000) {
      return res.status(403).json({ error: 'Not enough pixels: You need at least 200,000 pixels to create a faction' });
    }

    // Check if the user is already in a faction
    const [userCheck] = await pool.query('SELECT factionId FROM Users WHERE id = ?', [userData.id]);
    if (userCheck.length > 0 && userCheck[0].factionId !== null) {
      return res.status(403).json({ error: 'You are already in a faction and cannot create your own' });
    }

    // Proceed with faction creation
    const { name, description } = req.body; // Assuming these are sent in the request body
    const flagPath = req.file ? req.file.path : null; // Handle file upload

    // Create the faction in the database
    const [result] = await pool.query(`
      INSERT INTO Factions (name, description, flagPath, createdBy)
      VALUES (?, ?, ?, ?)`, [name, description, flagPath, userData.id]);

    // Update the user's factionId to the newly created faction's ID
    await pool.query('UPDATE Users SET factionId = ? WHERE id = ?', [result.insertId, userData.id]);

    res.status(201).json({ id: result.insertId, name, description, flagPath });
  } catch (error) {
    console.error('Error creating faction:', error);
    res.status(500).json({ error: 'Failed to create faction' });
  }
});

app.get('/api/factions/top', async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT f.*, 
             COUNT(u.id) as memberCount,
             SUM(u.totalPixels) as totalPixels
      FROM Factions f
      LEFT JOIN Users u ON u.factionId = f.id
      GROUP BY f.id
      ORDER BY totalPixels DESC
      LIMIT 100
    `);
    res.json(rows);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch factions' });
  }
});

app.get('/api/factions/invites', async (req, res) => {
  try {
    const user = req.user;
    if (!user?.regUser) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const [rows] = await pool.query(`
      SELECT i.*, f.name as factionName
      FROM FactionInvites i
      JOIN Factions f ON i.FactionId = f.id
      WHERE i.RegUserId = ? AND i.status = 'pending'
    `, [user.regUser.id]);

    res.json(rows);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch invites' });
  }
});

app.post('/api/factions/:id/invite', async (req, res) => {
  try {
    const user = req.user;
    const { username } = req.body;

    if (!user?.regUser) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    // Check if user is faction leader
    const [leaderCheck] = await pool.query(
      'SELECT 1 FROM Users WHERE id = ? AND factionId = ? AND factionRole = ?',
      [user.regUser.id, req.params.id, 'leader']
    );

    if (!leaderCheck.length) {
      return res.status(403).json({ error: 'Not faction leader' });
    }

    // Find invited user
    const [invitedUser] = await pool.query(
      'SELECT id, factionId FROM Users WHERE name = ?',
      [username]
    );

    if (!invitedUser.length) {
      return res.status(404).json({ error: 'User not found' });
    }

    if (invitedUser[0].factionId) {
      return res.status(400).json({ error: 'User already in a faction' });
    }

    // Create invite
    const [result] = await pool.query(
      'INSERT INTO FactionInvites (FactionId, RegUserId, status, createdAt) VALUES (?, ?, ?, NOW())',
      [req.params.id, invitedUser[0].id, 'pending']
    );

    res.json({ id: result.insertId });
  } catch (error) {
    res.status(500).json({ error: 'Failed to create invite' });
  }
});

app.post('/api/factions/invites/:id', async (req, res) => {
  try {
    const user = req.user;
    const { status } = req.body;

    if (!user?.regUser) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      // Get invite
      const [invites] = await connection.query(
        'SELECT * FROM FactionInvites WHERE id = ? AND RegUserId = ? AND status = ?',
        [req.params.id, user.regUser.id, 'pending']
      );

      if (!invites.length) {
        await connection.rollback();
        return res.status(404).json({ error: 'Invite not found' });
      }

      if (status === 'accepted') {
        // Update user
        await connection.query(
          'UPDATE Users SET factionId = ?, factionRole = ?, factionJoinedAt = NOW() WHERE id = ?',
          [invites[0].FactionId, 'member', user.regUser.id]
        );
  }

      // Update invite status
      await connection.query(
        'UPDATE FactionInvites SET status = ? WHERE id = ?',
        [status, req.params.id]
      );

      await connection.commit();
      res.json({ status: 'success' });
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  } catch (error) {
    res.status(500).json({ error: 'Failed to process invite' });
  }
});

// Serve static files
app.use('/public/factions', express.static(path.join(__dirname, '../public/factions')));

// Start server
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log('Factions server listening on port ' + PORT);
});