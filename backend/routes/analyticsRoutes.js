import { Router } from 'express';
import { authenticate, verifyAdmin } from '../middleware/authMiddleware.js';
import {
  getAnalyticsOverview,
  getAnalyticsByCategory,
  getAnalyticsTrends,
  getAnalyticsTopUsers,
  getAnalyticsTopAreas,
  getAnalyticsTimeline
} from '../controllers/analyticsController.js';

const router = Router();

router.use(authenticate, verifyAdmin);

router.get('/overview', getAnalyticsOverview);
router.get('/category', getAnalyticsByCategory);
router.get('/trends', getAnalyticsTrends);
router.get('/top-users', getAnalyticsTopUsers);
router.get('/top-areas', getAnalyticsTopAreas);
router.get('/timeline', getAnalyticsTimeline);

export default router;
