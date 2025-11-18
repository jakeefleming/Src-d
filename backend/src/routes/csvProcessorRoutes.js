import { Router } from 'express';
import { processCSV } from '../controllers/csvProcessorController.js';

const router = Router();

router.post('/', processCSV);

export default router;

