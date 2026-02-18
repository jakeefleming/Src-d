import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import { getEbitdaPerEmployeeEstimate } from '../controllers/estimateController.js';

const router = Router();
router.use(authenticate);

router.get('/ebitda-per-employee', getEbitdaPerEmployeeEstimate);

export default router;
