import User from '../models/User.js';

// Helper to support running without DB connection
function assertDBConnected() {
  if (!User.db?.client?.topology?.isConnected?.() && !process.env.MONGODB_URI) {
    const err = new Error('Database not connected. Set MONGODB_URI to enable persistence.');
    err.status = 503;
    throw err;
  }
}

export async function getCurrentUser(req, res, next) {
  try {
    assertDBConnected();
    // req.user is set by authenticate middleware
    res.json(req.user.toJSON());
  } catch (err) {
    next(err);
  }
}

export async function updateCurrentUser(req, res, next) {
  try {
    assertDBConnected();
    const updates = req.body || {};
    
    // Don't allow updating email or password through this endpoint
    delete updates.email;
    delete updates.password;
    
    const user = await User.findByIdAndUpdate(
      req.userId,
      updates,
      { new: true, runValidators: true }
    );
    
    if (!user) return res.status(404).json({ message: 'User not found' });
    res.json(user.toJSON());
  } catch (err) {
    next(err);
  }
}


