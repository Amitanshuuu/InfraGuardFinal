import { Router } from 'express';
import { param, body } from 'express-validator';
import { authenticate, checkRole } from '../middleware/authMiddleware.js';
import {
  getIssues,
  updateIssueStatus,
  getAdminAnalytics
} from '../controllers/issueController.js';

const router = Router();

router.get('/issues', authenticate, checkRole('admin'), getIssues);

router.patch(
  '/issues/:id/status',
  authenticate,
  checkRole('admin'),
  [
    param('id').isMongoId().withMessage('Invalid issue id'),
    body('status')
      .isIn(['Open', 'In Progress', 'Resolved'])
      .withMessage('Status is invalid')
  ],
  updateIssueStatus
);

router.get('/analytics', authenticate, checkRole('admin'), getAdminAnalytics);

export default router;
