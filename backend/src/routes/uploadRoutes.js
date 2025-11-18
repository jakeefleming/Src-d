import { Router } from 'express';
import { listUploads, createUpload, updateUpload, deleteUpload, downloadUpload } from '../controllers/uploadController.js';

const router = Router({ mergeParams: true });

router.get('/', listUploads);
router.post('/', createUpload);
router.put('/:id', updateUpload);
router.delete('/:id', deleteUpload);
router.get('/:id/download', downloadUpload);

export default router;


