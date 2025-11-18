import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import { getAssets, createAsset, updateAsset, deleteAsset } from '../controllers/assetController.js';

const router = Router();

// All asset routes require authentication
router.use(authenticate);

router.get('/', getAssets);
router.post('/', createAsset);
router.put('/:id', updateAsset);
router.delete('/:id', deleteAsset);

export default router;

