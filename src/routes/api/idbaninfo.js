import { query } from '../../data/sql/database';

async function idbaninfo(req, res, next) {
    try {
        const userId = req.query.id;

        if (!userId) {
            return res.status(400).json({ error: 'User ID is required' });
        }

        const userResult = await query('SELECT banned FROM Users WHERE id = ?', [userId]);

        if (!userResult || userResult.length === 0) {
            return res.status(404).json({ error: 'User not found' });
        }

        const userData = userResult[0];

        if (userData.banned === 0) {
            return res.status(200).json({ message: 'You are not banned' });
        }

        const banInfo = await query('SELECT ban_reason, ban_expiration, moderator FROM Users WHERE id = ?', [userId]);

        if (banInfo.length > 0) {
            const banDetails = banInfo[0];
            const duration = banDetails.ban_expiration ? Math.round((banDetails.ban_expiration.getTime() - Date.now()) / 1000) : 'Permanent';
            return res.status(200).json({
                moderator: banDetails.moderator,
                duration,
                reason: banDetails.ban_reason,
            });
        } else {
            return res.status(404).json({ error: 'Ban information not found' });
        }
    } catch (err) {
        next(err);
    }
}

export default idbaninfo; 