import { Router } from 'express';
import { listAssets, createAsset, updateAsset, deleteAsset } from '../controllers/portfolioController.js';

const router = Router({ mergeParams: true });

router.get('/', listAssets);
router.post('/', createAsset);
router.put('/:id', updateAsset);
router.delete('/:id', deleteAsset);

export default router;


