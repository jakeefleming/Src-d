import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import { getCurrentUser, updateCurrentUser } from '../controllers/userController.js';

const router = Router();

// All user routes require authentication
router.use(authenticate);

// Get current authenticated user
router.get('/me', getCurrentUser);

// Update current authenticated user
router.put('/me', updateCurrentUser);

export default router;


