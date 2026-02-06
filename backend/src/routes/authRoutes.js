import { Router } from 'express';
import { signup, login, forgotPassword, resetPassword, getGoogleSignInUrl, handleGoogleSignInCallback, getMicrosoftSignInUrl, handleMicrosoftSignInCallback } from '../controllers/authController.js';

const router = Router();

router.post('/signup', signup);
router.post('/login', login);
router.post('/forgot-password', forgotPassword);
router.post('/reset-password', resetPassword);

// Google Sign-In routes
router.get('/google/auth-url', getGoogleSignInUrl);
router.get('/google/callback', handleGoogleSignInCallback);

// Microsoft Sign-In routes
router.get('/microsoft/auth-url', getMicrosoftSignInUrl);
router.get('/microsoft/callback', handleMicrosoftSignInCallback);

export default router;

