import express from 'express';
import multer from 'multer';
import path from 'path';
import { fileURLToPath } from 'url';
import { createClient } from 'redis';
import { REDIS_URL } from '../../core/config.js';
import mysql from 'mysql2/promise';
import { Router } from 'express';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const router = Router();

// Create Redis client
const client = createClient({
  url: REDIS_URL
});

// Connect to Redis
client.connect().catch(console.error);

// Create MySQL connection pool
const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  user: process.env.DB_USER || 'pterodactyl',
  password: process.env.DB_PASSWORD || 'yourPassword',
  database: process.env.DB_NAME || 'panel',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
});

// Configure multer for flag uploads
const storage = multer.diskStorage({
  destination: function(req, file, cb) {
    cb(null, path.join(__dirname, '../../../public/factions/flags'));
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

// Get user's faction
router.get('/my', async (req, res) => {
  let connection;
  try {
    if (!req.user?.regUser) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    connection = await pool.getConnection();
    const [factionRows] = await connection.query(`
      SELECT 
        f.*,
        u.name as leader_name,
        f.totalPixels,
        (SELECT SUM(dailyFactionPixels) FROM Users WHERE faction_id = f.id) as dailyFactionPixels,
        f.created_at,
        f.updated_at,
        (SELECT COUNT(*) FROM Users WHERE faction_id = f.id) as member_count
      FROM Factions f 
      LEFT JOIN Users u ON f.leaderId = u.id 
      WHERE f.id = (SELECT faction_id FROM Users WHERE id = ?)`,
      [req.user.regUser.id]
    );

    if (factionRows.length === 0) {
      return res.status(404).json({ error: 'Not in a faction' });
    }

    // Just return the raw data without any formatting
    res.json(factionRows[0]);
  } catch (error) {
    console.error('Error getting faction:', error);
    res.status(500).json({ error: 'Failed to get faction' });
  } finally {
    if (connection) {
      connection.release();
    }
  }
});

// Get top factions
router.get('/top', async (req, res) => {
  let connection;
  try {
    connection = await pool.getConnection();

    // First get the user's leaderId if they are a leader
    let userLeaderId = null;
    if (req.user?.regUser) {
      const [leaderRows] = await connection.query(`
        SELECT id as leaderId 
        FROM Factions 
        WHERE leaderId = ?`,
        [req.user.regUser.id]
      );
      if (leaderRows.length > 0) {
        userLeaderId = leaderRows[0].leaderId;
      }
    }

    const [factions] = await connection.query(`
      WITH FactionUsers AS (
        SELECT 
          f.id as faction_id,
          JSON_ARRAYAGG(
            JSON_OBJECT(
              'id', u.id,
              'name', u.name,
              'isLeader', u.id = f.leaderId
            )
          ) as Users
        FROM Factions f
        LEFT JOIN Users u ON f.id = u.faction_id
        GROUP BY f.id
      )
      SELECT 
        f.id,
        f.name,
        f.description,
        f.flag_path,
        f.created_at,
        f.updated_at,
        f.created_by,
        f.totalPixels,
        f.leaderId,
        u.name as leader_name,
        (SELECT COUNT(*) FROM Users WHERE faction_id = f.id) as member_count,
        (SELECT SUM(dailyFactionPixels) FROM Users WHERE faction_id = f.id) as dailyPixels,
        fu.Users
      FROM Factions f
      LEFT JOIN Users u ON f.leaderId = u.id
      LEFT JOIN FactionUsers fu ON f.id = fu.faction_id
      ORDER BY f.totalPixels DESC
      LIMIT 10`);

    // Add userLeaderId to the response
    const response = {
      factions,
      userLeaderId
    };

    console.log('Factions data:', {
      factions: factions.map(f => ({
        id: f.id,
        name: f.name,
        leaderId: f.leaderId
      })),
      userLeaderId
    });

    res.json(response);
  } catch (error) {
    console.error('Error getting top factions:', error);
    res.status(500).json({ error: 'Internal server error' });
  } finally {
    if (connection) {
      connection.release();
    }
  }
});

// Get faction invites
router.get('/invites', async (req, res) => {
  let connection;
  try {
    if (!req.user?.regUser) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    connection = await pool.getConnection();
    const [invites] = await connection.query(`
      SELECT 
        fi.*,
        f.name as faction_name,
        f.totalPixels as faction_total_pixels,
        u.name as inviter_name
      FROM FactionInvites fi
      JOIN Factions f ON fi.faction_id = f.id
      JOIN Users u ON f.leaderId = u.id
      WHERE fi.user_id = ? AND fi.status = 'pending'`,
      [req.user.regUser.id]
    );

    if (!invites || invites.length === 0) {
      return res.json({ message: 'No invites' });
    }

    // Just return the raw data without any formatting
    res.json(invites);
  } catch (error) {
    console.error('Error getting faction invites:', error);
    res.status(500).json({ error: 'Internal server error' });
  } finally {
    if (connection) {
      connection.release();
    }
  }
});

// Create new faction
router.post('/', upload.single('flag'), async (req, res) => {
  let connection;
  try {
    console.log('Faction creation request:', {
      user: req.user?.regUser?.id,
      body: req.body,
      file: req.file
    });

    if (!req.user?.regUser) {
      return res.status(401).json({ error: 'Unauthorized: Please log in' });
    }

    const userId = req.user.regUser.id;
    const { name, description } = req.body;

    // Validate input
    if (!name || typeof name !== 'string' || name.length < 3 || name.length > 32) {
      return res.status(400).json({ error: 'Faction name must be between 3 and 32 characters' });
    }

    if (!description || typeof description !== 'string' || description.length > 500) {
      return res.status(400).json({ error: 'Description must be less than 500 characters' });
    }

    // Get user info from the database
    connection = await pool.getConnection();
    const [userRows] = await connection.query('SELECT id, faction_id FROM Users WHERE id = ?', [userId]);
    if (userRows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }
    const user = userRows[0];

    // Get totalPixels from Redis
    const ranks = await client.zRangeWithScores('rank', 0, -1, { REV: true });
    const userRank = ranks.find(r => r.value === userId.toString());
    const totalPixels = userRank ? Number(userRank.score) : 0;

    console.log('User stats:', {
      userId,
      totalPixels,
      currentFaction: user.faction_id
    });

    // Check if the user has enough pixels
    if (totalPixels < 200000) {
      return res.status(403).json({ error: 'Not enough pixels: You need at least 200,000 pixels to create a faction' });
    }

    // Check if the user is already in a faction
    if (user.faction_id !== null) {
      return res.status(403).json({ error: 'You are already in a faction and cannot create your own' });
    }

    // Handle flag upload
    let flagPath = null;
    if (req.file) {
      try {
        // Convert absolute path to relative path for storage
        const relativePath = path.relative(path.join(__dirname, '../../../public'), req.file.path);
        flagPath = relativePath.replace(/\\/g, '/'); // Convert Windows paths to URL format
        console.log('Flag path:', { original: req.file.path, relative: flagPath });
      } catch (error) {
        console.error('Error processing flag path:', error);
        throw error;
      }
    }

    // Start a transaction
    await connection.beginTransaction();

    try {
      console.log('Creating faction with data:', {
        name,
        description,
        flagPath,
        createdBy: userId
      });

      // Create the faction in the database
      const [result] = await connection.query(
        'INSERT INTO Factions (name, description, flag_path, created_by, leaderId, created_at, updated_at) VALUES (?, ?, ?, ?, ?, NOW(), NOW())',
        [name, description, flagPath, userId, userId]
      );

      console.log('Faction created:', result);

      // Update the user's factionId to the newly created faction's ID
      await connection.query(
        'UPDATE Users SET faction_id = ?, faction_role = ?, faction_joined_at = NOW() WHERE id = ?',
        [result.insertId, 'leader', userId]
      );

      await connection.commit();

      res.status(201).json({ 
        id: result.insertId, 
        name, 
        description, 
        flagPath: flagPath ? `/public/${flagPath}` : null 
      });
    } catch (error) {
      await connection.rollback();
      console.error('Database error creating faction:', error);
      throw error;
    }
  } catch (error) {
    console.error('Error creating faction:', error);
    // Send more detailed error response
    res.status(500).json({ 
      error: 'Failed to create faction',
      details: error.message,
      code: error.code
    });
  } finally {
    if (connection) {
      connection.release();
    }
  }
});

// Invite user to faction
router.post('/:id/invite', async (req, res) => {
  let connection;
  try {
    const user = req.user;
    const { username } = req.body;

    if (!user?.regUser) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    connection = await pool.getConnection();

    // Check if user is faction leader
    const [leaderCheck] = await connection.query(
      'SELECT 1 FROM Users WHERE id = ? AND faction_id = ? AND faction_role = ?',
      [user.regUser.id, req.params.id, 'leader']
    );

    if (!leaderCheck.length) {
      return res.status(403).json({ error: 'Not faction leader' });
    }

    // Find invited user
    const [invitedUser] = await connection.query(
      'SELECT id, faction_id FROM Users WHERE name = ?',
      [username]
    );

    if (!invitedUser.length) {
      return res.status(404).json({ error: 'User not found' });
    }

    if (invitedUser[0].faction_id) {
      return res.status(400).json({ error: 'User already in a faction' });
    }

    // Create invite
    const [result] = await connection.query(
      'INSERT INTO FactionInvites (FactionId, RegUserId, status, createdAt) VALUES (?, ?, ?, NOW())',
      [req.params.id, invitedUser[0].id, 'pending']
    );

    res.json({ id: result.insertId });
  } catch (error) {
    res.status(500).json({ error: 'Failed to create invite' });
  } finally {
    if (connection) {
      connection.release();
    }
  }
});

// Helper function to update faction total pixels
async function updateFactionPixels(connection, factionId) {
  try {
    // Get all users in the faction
    const [users] = await connection.query(
      'SELECT id FROM Users WHERE faction_id = ?',
      [factionId]
    );

    if (users.length === 0) {
      // If no users, set totalPixels to 0
      await connection.query(
        'UPDATE Factions SET totalPixels = 0 WHERE id = ?',
        [factionId]
      );
      return;
    }

    // Get total pixels for all users in the faction
    const ranks = await client.zRangeWithScores('rank', 0, -1, { REV: true });
    let totalPixels = 0;

    for (const user of users) {
      const userRank = ranks.find(r => r.value === user.id.toString());
      if (userRank) {
        totalPixels += Number(userRank.score);
      }
    }

    // Update faction total pixels
    await connection.query(
      'UPDATE Factions SET totalPixels = ? WHERE id = ?',
      [totalPixels, factionId]
    );
  } catch (error) {
    console.error('Error updating faction pixels:', error);
    throw error;
  }
}

// Accept/reject faction invite
router.post('/invites/:id', async (req, res) => {
  let connection;
  try {
    const user = req.user;
    const { status } = req.body;

    if (!user?.regUser) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    connection = await pool.getConnection();
    await connection.beginTransaction();

    try {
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
          'UPDATE Users SET faction_id = ?, faction_role = ?, faction_joined_at = NOW() WHERE id = ?',
          [invites[0].FactionId, 'member', user.regUser.id]
        );

        // Update faction total pixels
        await updateFactionPixels(connection, invites[0].FactionId);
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
    }
  } catch (error) {
    res.status(500).json({ error: 'Failed to process invite' });
  } finally {
    if (connection) {
      connection.release();
    }
  }
});

// Delete faction
router.delete('/:id', async (req, res) => {
  let connection;
  try {
    if (!req.user?.regUser) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    connection = await pool.getConnection();
    await connection.beginTransaction();

    try {
      // Check if user is faction leader
      const [faction] = await connection.query(
        'SELECT * FROM Factions WHERE id = ? AND leaderId = ?',
        [req.params.id, req.user.regUser.id]
      );

      if (!faction.length) {
        await connection.rollback();
        return res.status(403).json({ error: 'Not faction leader' });
      }

      // Remove all members from the faction
      await connection.query(
        'UPDATE Users SET faction_id = NULL, faction_role = NULL, faction_joined_at = NULL WHERE faction_id = ?',
        [req.params.id]
      );

      // Delete all invites
      await connection.query(
        'DELETE FROM FactionInvites WHERE FactionId = ?',
        [req.params.id]
      );

      // Delete the faction
      await connection.query(
        'DELETE FROM Factions WHERE id = ?',
        [req.params.id]
      );

      await connection.commit();
      res.json({ status: 'success' });
    } catch (error) {
      await connection.rollback();
      throw error;
    }
  } catch (error) {
    console.error('Error deleting faction:', error);
    res.status(500).json({ error: 'Failed to delete faction' });
  } finally {
    if (connection) {
      connection.release();
    }
  }
});

// Leave faction
router.post('/leave', async (req, res) => {
  let connection;
  try {
    if (!req.user?.regUser) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    connection = await pool.getConnection();
    await connection.beginTransaction();

    try {
      // Get user's current faction
      const [user] = await connection.query(
        'SELECT faction_id FROM Users WHERE id = ?',
        [req.user.regUser.id]
      );

      if (!user[0]?.faction_id) {
        await connection.rollback();
        return res.status(400).json({ error: 'Not in a faction' });
      }

      const factionId = user[0].faction_id;

      // Check if user is leader
      const [faction] = await connection.query(
        'SELECT leaderId FROM Factions WHERE id = ?',
        [factionId]
      );

      if (faction[0]?.leaderId === req.user.regUser.id) {
        await connection.rollback();
        return res.status(400).json({ error: 'Faction leader cannot leave. Transfer leadership or delete the faction.' });
      }

      // Remove user from faction
      await connection.query(
        'UPDATE Users SET faction_id = NULL, faction_role = NULL, faction_joined_at = NULL WHERE id = ?',
        [req.user.regUser.id]
      );

      // Update faction total pixels
      await updateFactionPixels(connection, factionId);

      await connection.commit();
      res.json({ status: 'success' });
    } catch (error) {
      await connection.rollback();
      throw error;
    }
  } catch (error) {
    console.error('Error leaving faction:', error);
    res.status(500).json({ error: 'Failed to leave faction' });
  } finally {
    if (connection) {
      connection.release();
    }
  }
});

// Join faction
router.post('/:id/join', async (req, res) => {
  let connection;
  try {
    if (!req.user?.regUser) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    connection = await pool.getConnection();
    await connection.beginTransaction();

    try {
      // Check if user is already in a faction
      const [user] = await connection.query(
        'SELECT faction_id FROM Users WHERE id = ?',
        [req.user.regUser.id]
      );

      if (user[0]?.faction_id) {
        await connection.rollback();
        return res.status(400).json({ error: 'Already in a faction' });
      }

      // Check if user owns a faction
      const [ownedFaction] = await connection.query(
        'SELECT id FROM Factions WHERE leaderId = ?',
        [req.user.regUser.id]
      );

      if (ownedFaction.length > 0) {
        await connection.rollback();
        return res.status(400).json({ error: 'Cannot join a faction while owning one' });
      }

      // Add user to faction
      await connection.query(
        'UPDATE Users SET faction_id = ?, faction_role = ?, faction_joined_at = NOW() WHERE id = ?',
        [req.params.id, 'member', req.user.regUser.id]
      );

      // Update faction total pixels
      await updateFactionPixels(connection, req.params.id);

      await connection.commit();
      res.json({ status: 'success' });
    } catch (error) {
      await connection.rollback();
      throw error;
    }
  } catch (error) {
    console.error('Error joining faction:', error);
    res.status(500).json({ error: 'Failed to join faction' });
  } finally {
    if (connection) {
      connection.release();
    }
  }
});

// Update faction
router.put('/:id', upload.single('flag'), async (req, res) => {
  let connection;
  try {
    if (!req.user?.regUser) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const { name, description } = req.body;

    connection = await pool.getConnection();
    await connection.beginTransaction();

    try {
      // Check if user is faction leader
      const [faction] = await connection.query(
        'SELECT * FROM Factions WHERE id = ? AND leaderId = ?',
        [req.params.id, req.user.regUser.id]
      );

      console.log('Faction check:', {
        factionId: req.params.id,
        userId: req.user.regUser.id,
        faction: faction
      });

      if (!faction.length) {
        await connection.rollback();
        return res.status(403).json({ error: 'Not faction leader' });
      }

      // Handle flag upload
      let flagPath = faction[0].flag_path;
      if (req.file) {
        const relativePath = path.relative(path.join(__dirname, '../../../public'), req.file.path);
        flagPath = relativePath.replace(/\\/g, '/');
      }

      // Update faction
      const [result] = await connection.query(
        'UPDATE Factions SET name = ?, description = ?, flag_path = ?, updated_at = NOW() WHERE id = ?',
        [name, description, flagPath, req.params.id]
      );

      console.log('Update result:', result);

      await connection.commit();
      res.json({ status: 'success' });
    } catch (error) {
      await connection.rollback();
      throw error;
    }
  } catch (error) {
    console.error('Error updating faction:', error);
    res.status(500).json({ error: 'Failed to update faction' });
  } finally {
    if (connection) {
      connection.release();
    }
  }
});

// Get faction members
router.get('/:id/members', async (req, res) => {
  let connection;
  try {
    connection = await pool.getConnection();
    const [members] = await connection.query(`
      SELECT 
        u.id,
        u.name,
        u.flag as country,
        u.faction_role,
        u.faction_joined_at,
        (SELECT COUNT(*) FROM Users WHERE faction_id = ?) as total_members
      FROM Users u
      WHERE u.faction_id = ?
      ORDER BY u.faction_role = 'leader' DESC, u.faction_joined_at ASC`,
      [req.params.id, req.params.id]
    );

    res.json(members);
  } catch (error) {
    console.error('Error getting faction members:', error);
    res.status(500).json({ error: 'Failed to get faction members' });
  } finally {
    if (connection) {
      connection.release();
    }
  }
});

// Update member role
router.put('/:id/members/:userId/role', async (req, res) => {
  let connection;
  try {
    if (!req.user?.regUser) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const { role } = req.body;

    connection = await pool.getConnection();
    await connection.beginTransaction();

    try {
      // Check if user is faction leader
      const [faction] = await connection.query(
        'SELECT * FROM Factions WHERE id = ? AND leaderId = ?',
        [req.params.id, req.user.regUser.id]
      );

      if (!faction.length) {
        await connection.rollback();
        return res.status(403).json({ error: 'Not faction leader' });
      }

      // Update member role
      await connection.query(
        'UPDATE Users SET faction_role = ? WHERE id = ? AND faction_id = ?',
        [role, req.params.userId, req.params.id]
      );

      await connection.commit();
      res.json({ status: 'success' });
    } catch (error) {
      await connection.rollback();
      throw error;
    }
  } catch (error) {
    console.error('Error updating member role:', error);
    res.status(500).json({ error: 'Failed to update member role' });
  } finally {
    if (connection) {
      connection.release();
    }
  }
});

// Transfer leadership
router.post('/:id/transfer', async (req, res) => {
  let connection;
  try {
    if (!req.user?.regUser) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const { memberId } = req.body;

    connection = await pool.getConnection();
    await connection.beginTransaction();

    try {
      // Check if user is faction leader
      const [faction] = await connection.query(
        'SELECT * FROM Factions WHERE id = ? AND leaderId = ?',
        [req.params.id, req.user.regUser.id]
      );

      if (!faction.length) {
        await connection.rollback();
        return res.status(403).json({ error: 'Not faction leader' });
      }

      // Check if new leader is in the faction
      const [member] = await connection.query(
        'SELECT * FROM Users WHERE id = ? AND faction_id = ?',
        [memberId, req.params.id]
      );

      if (!member.length) {
        await connection.rollback();
        return res.status(400).json({ error: 'Member not found in faction' });
      }

      // Update faction leader
      await connection.query(
        'UPDATE Factions SET leaderId = ? WHERE id = ?',
        [memberId, req.params.id]
      );

      // Update roles
      await connection.query(
        'UPDATE Users SET faction_role = ? WHERE id = ?',
        ['member', req.user.regUser.id]
      );
      await connection.query(
        'UPDATE Users SET faction_role = ? WHERE id = ?',
        ['leader', memberId]
      );

      await connection.commit();
      res.json({ status: 'success' });
    } catch (error) {
      await connection.rollback();
      throw error;
    }
  } catch (error) {
    console.error('Error transferring leadership:', error);
    res.status(500).json({ error: 'Failed to transfer leadership' });
  } finally {
    if (connection) {
      connection.release();
    }
  }
});

export default router; 