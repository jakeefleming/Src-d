import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import { generateOutreachEmail } from '../controllers/outreachController.js';
import { getCompanyOutreach, markOutreachSent } from '../controllers/outreachTrackingController.js';

const router = Router();

router.use(authenticate);

router.post('/generate', generateOutreachEmail);
router.get('/company/:companyId', getCompanyOutreach);
router.post('/mark-sent', markOutreachSent);

export default router;
