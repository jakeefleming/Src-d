import Upload from '../models/Upload.js';
import User from '../models/User.js';

function assertDBConnected() {
  if (!User.db?.client?.topology?.isConnected?.() && !process.env.MONGODB_URI) {
    const err = new Error('Database not connected. Set MONGODB_URI to enable persistence.');
    err.status = 503;
    throw err;
  }
}

export async function listUploads(req, res, next) {
  try {
    assertDBConnected();
    const { userId } = req.params;
    const uploads = await Upload.find({ user: userId }).sort({ createdAt: -1 });
    res.json(uploads);
  } catch (err) {
    next(err);
  }
}

export async function createUpload(req, res, next) {
  try {
    assertDBConnected();
    const { userId } = req.params;
    const payload = { ...req.body, user: userId };
    const created = await Upload.create(payload);
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
}

export async function updateUpload(req, res, next) {
  try {
    assertDBConnected();
    const { userId, id } = req.params;
    const updates = req.body || {};
    const updated = await Upload.findOneAndUpdate(
      { _id: id, user: userId },
      updates,
      { new: true, runValidators: true }
    );
    if (!updated) return res.status(404).json({ message: 'Upload not found' });
    res.json(updated);
  } catch (err) {
    next(err);
  }
}

export async function downloadUpload(req, res, next) {
  try {
    assertDBConnected();
    const { userId, id } = req.params;
    const upload = await Upload.findOne({ _id: id, user: userId });
    if (!upload) return res.status(404).json({ message: 'Upload not found' });
    const content = upload.fileContent || '';
    const fileName = upload.originalFileName || `${upload.name || 'upload'}.csv`;
    res.setHeader('Content-Type', upload.contentType || 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    return res.send(content);
  } catch (err) {
    next(err);
  }
}


