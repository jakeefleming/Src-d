import TopTarget from '../models/TopTarget.js';
import User from '../models/User.js';

function assertDBConnected() {
  if (!User.db?.client?.topology?.isConnected?.() && !process.env.MONGODB_URI) {
    const err = new Error('Database not connected. Set MONGODB_URI to enable persistence.');
    err.status = 503;
    throw err;
  }
}

export async function listTargets(req, res, next) {
  try {
    assertDBConnected();
    const { userId } = req.params;
    const targets = await TopTarget.find({ user: userId }).sort({ createdAt: -1 });
    res.json(targets);
  } catch (err) {
    next(err);
  }
}

export async function createTarget(req, res, next) {
  try {
    assertDBConnected();
    const { userId } = req.params;
    const payload = { ...req.body, user: userId };
    const created = await TopTarget.create(payload);
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
}

export async function updateTarget(req, res, next) {
  try {
    assertDBConnected();
    const { userId, id } = req.params;
    const updates = req.body || {};
    const updated = await TopTarget.findOneAndUpdate(
      { _id: id, user: userId },
      updates,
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
    const { userId, id } = req.params;
    const deleted = await TopTarget.findOneAndDelete({ _id: id, user: userId });
    if (!deleted) return res.status(404).json({ message: 'Target not found' });
    res.status(204).send();
  } catch (err) {
    next(err);
  }
}

