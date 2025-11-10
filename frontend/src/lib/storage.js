const STORAGE_KEY = 'jasoc_uploads';

/**
 * Get all uploads from localStorage
 * @returns {Array<import('./types.js').Upload>}
 */
export function getUploads() {
  const stored = localStorage.getItem(STORAGE_KEY);
  if (!stored) return [];
  try {
    return JSON.parse(stored);
  } catch {
    return [];
  }
}

/**
 * Save all uploads to localStorage
 * @param {Array<import('./types.js').Upload>} uploads
 */
export function saveUploads(uploads) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(uploads));
}

/**
 * Add a new upload
 * @param {import('./types.js').Upload} upload
 */
export function addUpload(upload) {
  const uploads = getUploads();
  uploads.push(upload);
  saveUploads(uploads);
  return upload;
}

/**
 * Update an existing upload
 * @param {string} id
 * @param {Partial<import('./types.js').Upload>} updates
 */
export function updateUpload(id, updates) {
  const uploads = getUploads();
  const index = uploads.findIndex(u => u.id === id);
  if (index === -1) return null;
  
  uploads[index] = { ...uploads[index], ...updates };
  saveUploads(uploads);
  return uploads[index];
}

/**
 * Generate a UUID
 * @returns {string}
 */
export function generateUUID() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

// Store uploaded file text content by upload id for download placeholder
const FILE_KEY_PREFIX = 'jasoc_upload_file:';

export function setUploadFileContent(id, text) {
  try {
    localStorage.setItem(FILE_KEY_PREFIX + id, text || '');
  } catch {
    // ignore quota errors
  }
}

export function getUploadFileContent(id) {
  try {
    return localStorage.getItem(FILE_KEY_PREFIX + id) || '';
  } catch {
    return '';
  }
}

