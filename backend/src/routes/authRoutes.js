import { Router } from 'express';
import { signup, login, forgotPassword, resetPassword, getGoogleSignInUrl, handleGoogleSignInCallback } from '../controllers/authController.js';

const router = Router();

router.post('/signup', signup);
router.post('/login', login);
router.post('/forgot-password', forgotPassword);
router.post('/reset-password', resetPassword);

// Google Sign-In routes
router.get('/google/auth-url', getGoogleSignInUrl);
router.get('/google/callback', handleGoogleSignInCallback);

export default router;

