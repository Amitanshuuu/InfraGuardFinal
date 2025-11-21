import { Router } from 'express';
import { body, param } from 'express-validator';
import {
  createIssue,
  getIssues,
  getIssuesByStatus,
  getIssuesSummary,
  getCriticalAreas,
  getPredictedHotspots,
  updateIssueStatus,
  voteOnIssue
} from '../controllers/issueController.js';
import { authenticate, authorize } from '../middleware/authMiddleware.js';

const router = Router();

const issueBaseValidation = [
  body('title').trim().notEmpty().withMessage('Title is required'),
  body('description').trim().notEmpty().withMessage('Description is required'),
  body('imageUrl').optional().isString().withMessage('Image URL must be a string'),
  body('category')
    .optional()
    .isIn(['pothole', 'streetlight', 'garbage', 'waterlogging', 'road crack', 'others'])
    .withMessage('Category override is invalid'),
  body('severity')
    .optional()
    .isIn(['low', 'medium', 'high'])
    .withMessage('Severity override is invalid'),
  body('location.lat')
    .isFloat({ min: -90, max: 90 })
    .withMessage('Latitude must be between -90 and 90'),
  body('location.lng')
    .isFloat({ min: -180, max: 180 })
    .withMessage('Longitude must be between -180 and 180'),
  body('status')
    .optional()
    .isIn(['Open', 'Acknowledged', 'In Progress', 'Resolved'])
    .withMessage('Status is invalid')
];

router.post('/', authenticate, issueBaseValidation, createIssue);
router.get('/', getIssues);
router.get('/summary', authenticate, authorize('admin'), getIssuesSummary);
router.get('/critical-areas', authenticate, authorize('admin'), getCriticalAreas);
router.get('/predict', authenticate, authorize('admin'), getPredictedHotspots);
router.get('/:status', getIssuesByStatus);
router.post(
  '/:id/vote',
  authenticate,
  [param('id').isMongoId().withMessage('Invalid issue id'), body('type').isIn(['up', 'down']).withMessage('Vote type must be "up" or "down"')],
  voteOnIssue
);
router.patch(
  '/:id',
  authenticate,
  authorize('admin'),
  [
    param('id').isMongoId().withMessage('Invalid issue id'),
    body('status')
      .isIn(['Open', 'Acknowledged', 'In Progress', 'Resolved'])
      .withMessage('Status is invalid')
  ],
  updateIssueStatus
);

// TEMP: added dedicated status route — verify and remove if redundant
router.put(
  '/:id/status',
  authenticate,
  authorize('admin'),
  [
    param('id').isMongoId().withMessage('Invalid issue id'),
    body('status')
      .isIn(['Open', 'Acknowledged', 'In Progress', 'Resolved'])
      .withMessage('Status is invalid')
  ],
  updateIssueStatus
);

export default router;
