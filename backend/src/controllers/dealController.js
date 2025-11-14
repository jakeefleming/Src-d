import Deal from '../models/Deal.js';
import User from '../models/User.js';

function assertDBConnected() {
  if (!User.db?.client?.topology?.isConnected?.() && !process.env.MONGODB_URI) {
    const err = new Error('Database not connected. Set MONGODB_URI to enable persistence.');
    err.status = 503;
    throw err;
  }
}

export async function listDeals(req, res, next) {
  try {
    assertDBConnected();
    const userId = req.userId || req.params.userId;
    const deals = await Deal.find({ user: userId }).sort({ createdAt: -1 });
    res.json(deals);
  } catch (err) {
    next(err);
  }
}

export async function createDeal(req, res, next) {
  try {
    assertDBConnected();
    const userId = req.userId || req.params.userId;
    const payload = { ...req.body, user: userId };
    const created = await Deal.create(payload);
    res.status(201).json(created);
  } catch (err) {
    if (err.name === 'ValidationError') {
      return res.status(400).json({ message: err.message });
    }
    next(err);
  }
}

export async function updateDeal(req, res, next) {
  try {
    assertDBConnected();
    const userId = req.userId || req.params.userId;
    const { id } = req.params;
    const updates = req.body || {};
    const updated = await Deal.findOneAndUpdate(
      { _id: id, user: userId },
      updates,
      { new: true, runValidators: true }
    );
    if (!updated) return res.status(404).json({ message: 'Deal not found' });
    res.json(updated);
  } catch (err) {
    next(err);
  }
}

export async function deleteDeal(req, res, next) {
  try {
    assertDBConnected();
    const userId = req.userId || req.params.userId;
    const { id } = req.params;
    const deleted = await Deal.findOneAndDelete({ _id: id, user: userId });
    if (!deleted) return res.status(404).json({ message: 'Deal not found' });
    res.status(204).send();
  } catch (err) {
    next(err);
  }
}

