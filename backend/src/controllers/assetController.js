import Asset from '../models/Asset.js';

// Helper to support running without DB connection
function assertDBConnected() {
  if (!Asset.db?.client?.topology?.isConnected?.() && !process.env.MONGODB_URI) {
    const err = new Error('Database not connected. Set MONGODB_URI to enable persistence.');
    err.status = 503;
    throw err;
  }
}

export async function getAssets(req, res, next) {
  try {
    assertDBConnected();
    const assets = await Asset.find({ userId: req.userId }).sort({ createdAt: -1 });
    res.json(assets);
  } catch (err) {
    next(err);
  }
}

export async function createAsset(req, res, next) {
  try {
    assertDBConnected();
    const asset = await Asset.create({
      userId: req.userId,
      ...req.body,
    });
    res.status(201).json(asset);
  } catch (err) {
    if (err.name === 'ValidationError') {
      return res.status(400).json({ message: err.message });
    }
    next(err);
  }
}

export async function updateAsset(req, res, next) {
  try {
    assertDBConnected();
    const { id } = req.params;
    const asset = await Asset.findOneAndUpdate(
      { _id: id, userId: req.userId },
      req.body,
      { new: true, runValidators: true }
    );
    if (!asset) {
      return res.status(404).json({ message: 'Asset not found' });
    }
    res.json(asset);
  } catch (err) {
    next(err);
  }
}

export async function deleteAsset(req, res, next) {
  try {
    assertDBConnected();
    const { id } = req.params;
    const asset = await Asset.findOneAndDelete({ _id: id, userId: req.userId });
    if (!asset) {
      return res.status(404).json({ message: 'Asset not found' });
    }
    res.status(204).send();
  } catch (err) {
    next(err);
  }
}

