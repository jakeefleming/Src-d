import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import {
  getOutlookAuthUrl,
  handleOutlookCallback,
  getOutlookStatus,
  disconnectOutlook,
} from '../controllers/outlookController.js';

const router = Router();

// OAuth callback doesn't require authentication (handled via state)
router.get('/callback', handleOutlookCallback);

// All other routes require authentication
router.use(authenticate);

router.get('/auth-url', getOutlookAuthUrl);
router.get('/status', getOutlookStatus);
router.post('/disconnect', disconnectOutlook);

export default router;
