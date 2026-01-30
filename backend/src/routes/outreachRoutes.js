import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import { generateOutreachEmail } from '../controllers/outreachController.js';
import { getCompanyOutreach, markOutreachSent, getDraft, saveDraft } from '../controllers/outreachTrackingController.js';
import { sendOutreachEmail } from '../controllers/outreachEmailController.js';

const router = Router();

router.use(authenticate);

router.post('/generate', generateOutreachEmail);
router.get('/company/:companyId', getCompanyOutreach);
router.post('/mark-sent', markOutreachSent);
router.get('/draft', getDraft);
router.post('/draft', saveDraft);
router.post('/send-email', sendOutreachEmail);

export default router;
