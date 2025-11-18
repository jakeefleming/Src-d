import Upload from '../models/Upload.js';
import User from '../models/User.js';
import Target from '../models/Target.js';
import { parseCSV, companyToTarget } from '../utils/csvParser.js';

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
    
    // Check if status is being changed to "done"
    const wasStatusChangedToDone = updates.status === 'done';
    const upload = await Upload.findOne({ _id: id, user: userId });
    
    if (!upload) return res.status(404).json({ message: 'Upload not found' });
    
    // If status is being changed to "done" and upload has fileContent, process CSV
    if (wasStatusChangedToDone && upload.status !== 'done' && upload.fileContent) {
      try {
        // Parse CSV content
        const companies = parseCSV(upload.fileContent);
        
        if (companies.length > 0) {
          // Convert companies to Target format
          const targetsData = companies.map(company => companyToTarget(company, userId));
          
          // Sort by score and mark top 3 as featured
          targetsData.sort((a, b) => (b.score || 0) - (a.score || 0));
          targetsData.slice(0, 3).forEach(target => {
            target.featured = true;
          });
          
          // Create Target entries (not in pipeline, so stage is null)
          await Target.insertMany(targetsData);
        }
      } catch (parseError) {
        console.error('Error processing CSV for upload:', parseError);
        // Continue with status update even if CSV parsing fails
      }
    }
    
    const updated = await Upload.findOneAndUpdate(
      { _id: id, user: userId },
      updates,
      { new: true, runValidators: true }
    );
    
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


