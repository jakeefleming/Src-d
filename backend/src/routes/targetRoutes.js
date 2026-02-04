import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import { 
  listTargets, 
  listPipelineTargets, 
  listTopTargets,
  createTarget, 
  updateTarget, 
  moveToPipeline,
  deleteTarget,
  rescoreTargets,
} from '../controllers/targetController.js';

const router = Router();

// All target routes require authentication
router.use(authenticate);

// Get all targets
router.get('/', listTargets);
// Get only targets in pipeline (for Deal Tracker)
router.get('/pipeline', listPipelineTargets);
// Get only top targets not in pipeline
router.get('/top', listTopTargets);
// Re-run thesis-based scoring for top targets
router.post('/rescore', rescoreTargets);

// Create a new target
router.post('/', createTarget);

// Move target to pipeline
router.post('/:id/move-to-pipeline', moveToPipeline);

// Update target
router.put('/:id', updateTarget);

// Delete target
router.delete('/:id', deleteTarget);

export default router;

