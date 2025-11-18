import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import {
  getDashboard,
  upsertDashboard,
  syncDashboardFromTargets,
  deleteDashboard,
  getDashboardSnapshot,
} from '../controllers/dashboardController.js';

const router = Router();

router.use(authenticate);

router.get('/', getDashboard);
router.get('/snapshot', getDashboardSnapshot);
router.put('/', upsertDashboard);
router.post('/sync', syncDashboardFromTargets);
router.delete('/', deleteDashboard);

export default router;

