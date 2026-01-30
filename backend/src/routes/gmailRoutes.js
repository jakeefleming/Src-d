import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import {
  getGmailAuthUrl,
  handleGmailCallback,
  getGmailStatus,
  disconnectGmail,
} from '../controllers/gmailController.js';

const router = Router();

// OAuth callback doesn't require authentication (handled via state)
router.get('/callback', handleGmailCallback);

// All other routes require authentication
router.use(authenticate);

router.get('/auth-url', getGmailAuthUrl);
router.get('/status', getGmailStatus);
router.post('/disconnect', disconnectGmail);

export default router;
