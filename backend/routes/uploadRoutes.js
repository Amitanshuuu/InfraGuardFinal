import { Router } from 'express';
import { authenticate } from '../middleware/authMiddleware.js';
import { singleImageUpload } from '../middleware/uploadMiddleware.js';
import { uploadImage } from '../controllers/uploadController.js';

const router = Router();

router.post('/', authenticate, singleImageUpload, uploadImage);

export default router;
