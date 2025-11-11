import { Router } from 'express';
import { listTargets, createTarget, updateTarget, deleteTarget } from '../controllers/topTargetController.js';

const router = Router({ mergeParams: true });

router.get('/', listTargets);
router.post('/', createTarget);
router.put('/:id', updateTarget);
router.delete('/:id', deleteTarget);

export default router;

