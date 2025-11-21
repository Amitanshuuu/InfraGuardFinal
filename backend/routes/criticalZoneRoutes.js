import { Router } from 'express';
import { getCriticalZones, getCriticalZoneByIssue } from '../controllers/issueController.js';

const router = Router();

router.get('/', getCriticalZones);
router.get('/:issueId', getCriticalZoneByIssue);

export default router;
