import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import {
  getDashboard,
  upsertDashboard,
  syncDashboardFromDeals,
  deleteDashboard,
  getDashboardSnapshot,
} from '../controllers/dashboardController.js';

const router = Router();

router.use(authenticate);

router.get('/', getDashboard);
router.get('/snapshot', getDashboardSnapshot);
router.put('/', upsertDashboard);
router.post('/sync', syncDashboardFromDeals);
router.delete('/', deleteDashboard);

export default router;

