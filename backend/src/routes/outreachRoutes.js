import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import { generateOutreachEmail } from '../controllers/outreachController.js';

const router = Router();

router.use(authenticate);

router.post('/generate', generateOutreachEmail);

export default router;
