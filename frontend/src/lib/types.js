/**
 * @typedef {'uploaded' | 'processing' | 'done'} UploadStatus
 */

/**
 * @typedef {Object} Upload
 * @property {string} id - UUID
 * @property {string} name - Original filename or friendly name
 * @property {number} rowCount - Number of rows (fake for now)
 * @property {string} createdAt - ISO timestamp
 * @property {UploadStatus} status - Current status
 */

export const UploadStatus = {
  UPLOADED: 'uploaded',
  PROCESSING: 'processing',
  DONE: 'done',
};

export {};

