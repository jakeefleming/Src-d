import { Router } from 'express';
import { listUploads, createUpload, updateUpload, downloadUpload } from '../controllers/uploadController.js';

const router = Router({ mergeParams: true });

router.get('/', listUploads);
router.post('/', createUpload);
router.put('/:id', updateUpload);
router.get('/:id/download', downloadUpload);

export default router;


