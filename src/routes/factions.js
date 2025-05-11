import express from 'express';
import multer from 'multer';
import path from 'path';
import { Faction, FactionInvite, FactionMember, RegUser } from '../data/sql/index.js';
import { isAuthenticated } from '../middleware/auth.js';
import logger from '../core/logger.js';
import session from '../core/session.js';
import passport from '../core/passport.js';

const router = express.Router();

// Add session and passport middleware
router.use(session);
router.use(passport.initialize());
router.use(passport.session());

// Configure multer for faction flag uploads
const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        cb(null, path.join(__dirname, '../../public/factions'));
    },
    filename: function (req, file, cb) {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, 'faction-' + uniqueSuffix + path.extname(file.originalname));
    }
});

const uploadMulter = multer({
    storage: storage,
    limits: { fileSize: 1024 * 1024 }, // 1MB
    fileFilter: function (req, file, cb) {
        const filetypes = /jpeg|jpg|png/;
        const extname = filetypes.test(path.extname(file.originalname).toLowerCase());
        const mimetype = filetypes.test(file.mimetype);
        if (extname && mimetype) {
            return cb(null, true);
        }
        cb(new Error('Only .png, .jpg and .jpeg format allowed!'));
    }
});

// Get top factions
router.get('/top', async (req, res) => {
    try {
        const factions = await Faction.findAll({
            order: [['totalPixels', 'DESC']],
            limit: 100,
            include: [{
                model: RegUser,
                attributes: ['id', 'username', 'totalPixels'],
                through: {
                    attributes: ['role']
                }
            }]
        });
        res.json(factions);
    } catch (error) {
        logger.error('Error fetching top factions:', error);
        res.status(500).json({ error: 'Failed to fetch factions' });
    }
});

// Get faction invites
router.get('/invites', isAuthenticated, async (req, res) => {
    try {
        if (!req.user || !req.user.regUser) {
            return res.status(401).json({ error: 'Unauthorized' });
        }

        const invites = await FactionInvite.findAll({
            where: {
                RegUserId: req.user.regUser.id,
                status: 'pending'
            },
            include: [{
                model: Faction,
                attributes: ['id', 'name', 'description']
            }]
        });
        res.json(invites);
    } catch (error) {
        logger.error('Error fetching invites:', error);
        res.status(500).json({ error: 'Failed to fetch invites' });
    }
});

// Create new faction
router.post('/', isAuthenticated, uploadMulter.single('flag'), async (req, res) => {
    try {
        if (!req.user || !req.user.regUser) {
            return res.status(401).json({ error: 'Unauthorized' });
        }

        const user = await RegUser.findByPk(req.user.regUser.id);
        if (!user) {
            return res.status(404).json({ error: 'User not found' });
        }

        if (user.totalPixels < 200000) {
            return res.status(403).json({ error: 'Need 200,000 pixels to create faction' });
        }

        if (user.factionId) {
            return res.status(400).json({ error: 'Already in a faction' });
        }

        const faction = await Faction.create({
            name: req.body.name,
            description: req.body.description,
            flagPath: req.file ? req.file.filename : null
        });

        await FactionMember.create({
            FactionId: faction.id,
            RegUserId: user.id,
            role: 'leader'
        });

        await user.update({
            factionId: faction.id,
            factionRole: 'leader',
            factionJoinedAt: new Date()
        });

        res.json(faction);
    } catch (error) {
        logger.error('Error creating faction:', error);
        res.status(500).json({ error: 'Failed to create faction' });
    }
});

// Invite user to faction
router.post('/:id/invite', isAuthenticated, async (req, res) => {
    try {
        if (!req.user || !req.user.regUser) {
            return res.status(401).json({ error: 'Unauthorized' });
        }

        const faction = await Faction.findByPk(req.params.id, {
            include: [{
                model: FactionMember,
                where: {
                    RegUserId: req.user.regUser.id,
                    role: 'leader'
                }
            }]
        });

        if (!faction) {
            return res.status(403).json({ error: 'Not faction leader' });
        }

        const invitedUser = await RegUser.findOne({
            where: { username: req.body.username }
        });

        if (!invitedUser) {
            return res.status(404).json({ error: 'User not found' });
        }

        if (invitedUser.factionId) {
            return res.status(400).json({ error: 'User already in a faction' });
        }

        const existingInvite = await FactionInvite.findOne({
            where: {
                FactionId: faction.id,
                RegUserId: invitedUser.id,
                status: 'pending'
            }
        });

        if (existingInvite) {
            return res.status(400).json({ error: 'User already has a pending invite' });
        }

        const invite = await FactionInvite.create({
            FactionId: faction.id,
            RegUserId: invitedUser.id,
            invitedBy: req.user.regUser.id
        });

        res.json(invite);
    } catch (error) {
        logger.error('Error creating invite:', error);
        res.status(500).json({ error: 'Failed to create invite' });
    }
});

// Accept faction invite
router.post('/invites/:id', isAuthenticated, async (req, res) => {
    try {
        if (!req.user || !req.user.regUser) {
            return res.status(401).json({ error: 'Unauthorized' });
        }

        const invite = await FactionInvite.findOne({
            where: {
                id: req.params.id,
                RegUserId: req.user.regUser.id,
                status: 'pending'
            },
            include: [Faction]
        });

        if (!invite) {
            return res.status(404).json({ error: 'Invite not found' });
        }

        if (req.body.status === 'accepted') {
            await FactionMember.create({
                FactionId: invite.Faction.id,
                RegUserId: req.user.regUser.id,
                role: 'member'
            });

            await RegUser.update({
                factionId: invite.Faction.id,
                factionRole: 'member',
                factionJoinedAt: new Date()
            }, {
                where: { id: req.user.regUser.id }
            });
        }

        await invite.update({ status: req.body.status });
        res.json(invite);
    } catch (error) {
        logger.error('Error processing invite:', error);
        res.status(500).json({ error: 'Failed to process invite' });
    }
});

// Kick member from faction
router.post('/:id/kick', isAuthenticated, async (req, res) => {
    try {
        if (!req.user || !req.user.regUser) {
            return res.status(401).json({ error: 'Unauthorized' });
        }

        const faction = await Faction.findByPk(req.params.id, {
            include: [{
                model: FactionMember,
                where: {
                    RegUserId: req.user.regUser.id,
                    role: 'leader'
                }
            }]
        });

        if (!faction) {
            return res.status(403).json({ error: 'Not faction leader' });
        }

        const member = await FactionMember.findOne({
            where: {
                FactionId: faction.id,
                RegUserId: req.body.userId
            }
        });

        if (!member) {
            return res.status(404).json({ error: 'Member not found' });
        }

        await member.destroy();
        await RegUser.update({
            factionId: null,
            factionRole: null,
            factionJoinedAt: null
        }, {
            where: { id: req.body.userId }
        });

        res.json({ success: true });
    } catch (error) {
        logger.error('Error kicking member:', error);
        res.status(500).json({ error: 'Failed to kick member' });
    }
});

// Transfer leadership
router.post('/:id/transfer', isAuthenticated, async (req, res) => {
    try {
        if (!req.user || !req.user.regUser) {
            return res.status(401).json({ error: 'Unauthorized' });
        }

        const faction = await Faction.findByPk(req.params.id, {
            include: [{
                model: FactionMember,
                where: {
                    RegUserId: req.user.regUser.id,
                    role: 'leader'
                }
            }]
        });

        if (!faction) {
            return res.status(403).json({ error: 'Not faction leader' });
        }

        const newLeader = await FactionMember.findOne({
            where: {
                FactionId: faction.id,
                RegUserId: req.body.userId
            }
        });

        if (!newLeader) {
            return res.status(404).json({ error: 'Member not found' });
        }

        await FactionMember.update(
            { role: 'member' },
            { where: { RegUserId: req.user.regUser.id } }
        );

        await FactionMember.update(
            { role: 'leader' },
            { where: { RegUserId: req.body.userId } }
        );

        await RegUser.update(
            { factionRole: 'member' },
            { where: { id: req.user.regUser.id } }
        );

        await RegUser.update(
            { factionRole: 'leader' },
            { where: { id: req.body.userId } }
        );

        res.json({ success: true });
    } catch (error) {
        logger.error('Error transferring leadership:', error);
        res.status(500).json({ error: 'Failed to transfer leadership' });
    }
});

export default router; 