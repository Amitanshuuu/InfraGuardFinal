// TEMP: restored by automation — verify and remove if needed
import { Router } from 'express';
import { authenticate } from '../middleware/authMiddleware.js';
import {
  createComment,
  getComments,
  createCommentValidation,
  getCommentsValidation
} from '../controllers/commentController.js';

const router = Router();

router.post('/', authenticate, createCommentValidation, createComment);
router.get('/:issueId', getCommentsValidation, getComments);

export default router;
