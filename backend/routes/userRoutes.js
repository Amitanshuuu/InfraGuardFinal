import { Router } from 'express';
import { body, param, validationResult } from 'express-validator';
import { authenticate } from '../middleware/authMiddleware.js';
import {
  getCurrentUserActivity,
  getCurrentUserProfile,
  updateCurrentUserProfile,
  getUserProfileById,
  getUserActivityById
} from '../controllers/userController.js';

const router = Router();

router.use(authenticate);

// Current user routes
router.get('/profile', getCurrentUserProfile);
router.get('/activity', getCurrentUserActivity);

router.patch(
  '/profile',
  [
    body('name')
      .optional()
      .isString()
      .trim()
      .isLength({ min: 2, max: 120 })
      .withMessage('Name must be between 2 and 120 characters'),
    body('profileImage')
      .optional()
      .isString()
      .trim()
      .isLength({ max: 600 })
      .withMessage('Profile image URL must be a valid string')
  ],
  (req, res, next) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(422).json({ errors: errors.array() });
    }

    return updateCurrentUserProfile(req, res, next);
  }
);

// Public profile routes (view other users)
router.get(
  '/:id/profile',
  [
    param('id').isMongoId().withMessage('Invalid user ID')
  ],
  (req, res, next) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(422).json({ errors: errors.array() });
    }
    return getUserProfileById(req, res, next);
  }
);

router.get(
  '/:id/activity',
  [
    param('id').isMongoId().withMessage('Invalid user ID')
  ],
  (req, res, next) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(422).json({ errors: errors.array() });
    }
    return getUserActivityById(req, res, next);
  }
);

export default router;
