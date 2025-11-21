import express from 'express';
import { authenticate } from '../middleware/authMiddleware.js';
import { getUserPoints, buildGamificationSummary } from '../services/gamificationService.js';
import { User } from '../models/User.js';

const router = express.Router();

/**
 * GET /api/gamification/user/:userId
 * Get user's gamification stats (points, level, progress)
 */
router.get('/user/:userId', authenticate, async (req, res, next) => {
  try {
    const { userId } = req.params;
    const stats = await getUserPoints(userId);
    return res.json(stats);
  } catch (error) {
    return next(error);
  }
});

/**
 * GET /api/gamification/leaderboard
 * Get top users by points
 * Query params: limit (default 10)
 */
router.get('/leaderboard', authenticate, async (req, res, next) => {
  try {
    const limit = Math.min(parseInt(req.query.limit, 10) || 10, 50);
    
    const topUsers = await User.find()
      .select('name points level profileImage')
      .sort({ points: -1 })
      .limit(limit)
      .lean();

    const leaderboard = topUsers.map((user, index) => ({
      rank: index + 1,
      userId: user._id,
      name: user.name,
      points: user.points || 0,
      level: user.level || 'Citizen',
      profileImage: user.profileImage || '',
      ...buildGamificationSummary(user.points || 0)
    }));

    return res.json({ leaderboard });
  } catch (error) {
    return next(error);
  }
});

/**
 * GET /api/gamification/me
 * Get current user's gamification stats
 */
router.get('/me', authenticate, async (req, res, next) => {
  try {
    const stats = await getUserPoints(req.user._id);
    return res.json(stats);
  } catch (error) {
    return next(error);
  }
});

export default router;
