import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import { listDeals, createDeal, updateDeal, deleteDeal } from '../controllers/dealController.js';

const router = Router({ mergeParams: true });

router.use(authenticate);

router.get('/', listDeals);
router.post('/', createDeal);
router.put('/:id', updateDeal);
router.delete('/:id', deleteDeal);

export default router;

