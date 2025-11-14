import Target from '../models/Target.js';
import User from '../models/User.js';

function assertDBConnected() {
  if (!User.db?.client?.topology?.isConnected?.() && !process.env.MONGODB_URI) {
    const err = new Error('Database not connected. Set MONGODB_URI to enable persistence.');
    err.status = 503;
    throw err;
  }
}

// Get all targets (both in pipeline and not)
export async function listTargets(req, res, next) {
  try {
    assertDBConnected();
    const targets = await Target.find({ userId: req.userId }).sort({ createdAt: -1 });
    res.json(targets);
  } catch (err) {
    next(err);
  }
}

// Get only targets in pipeline (for Deal Tracker)
export async function listPipelineTargets(req, res, next) {
  try {
    assertDBConnected();
    const targets = await Target.find({ 
      userId: req.userId,
      stage: { $ne: null }
    }).sort({ createdAt: -1 });
    res.json(targets);
  } catch (err) {
    next(err);
  }
}

// Get only targets not in pipeline (for Top Targets page)
export async function listTopTargets(req, res, next) {
  try {
    assertDBConnected();
    const targets = await Target.find({ 
      userId: req.userId,
      stage: null
    }).sort({ score: -1, createdAt: -1 });
    res.json(targets);
  } catch (err) {
    next(err);
  }
}

export async function createTarget(req, res, next) {
  try {
    assertDBConnected();
    const payload = { ...req.body, userId: req.userId };
    const created = await Target.create(payload);
    res.status(201).json(created);
  } catch (err) {
    if (err.name === 'ValidationError') {
      return res.status(400).json({ message: err.message });
    }
    next(err);
  }
}

export async function updateTarget(req, res, next) {
  try {
    assertDBConnected();
    const { id } = req.params;
    const updates = req.body || {};
    const updated = await Target.findOneAndUpdate(
      { _id: id, userId: req.userId },
      updates,
      { new: true, runValidators: true }
    );
    if (!updated) return res.status(404).json({ message: 'Target not found' });
    res.json(updated);
  } catch (err) {
    if (err.name === 'ValidationError') {
      return res.status(400).json({ message: err.message });
    }
    next(err);
  }
}

// Move target to pipeline (set stage to 'outreach')
export async function moveToPipeline(req, res, next) {
  try {
    assertDBConnected();
    const { id } = req.params;
    const updated = await Target.findOneAndUpdate(
      { _id: id, userId: req.userId },
      { stage: 'outreach', lastContacted: new Date() },
      { new: true, runValidators: true }
    );
    if (!updated) return res.status(404).json({ message: 'Target not found' });
    res.json(updated);
  } catch (err) {
    next(err);
  }
}

export async function deleteTarget(req, res, next) {
  try {
    assertDBConnected();
    const { id } = req.params;
    const deleted = await Target.findOneAndDelete({ _id: id, userId: req.userId });
    if (!deleted) return res.status(404).json({ message: 'Target not found' });
    res.status(204).send();
  } catch (err) {
    next(err);
  }
}

