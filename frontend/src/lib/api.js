import { getUploads, addUpload, updateUpload } from './storage.js';
import { companies } from './companies.js';

/**
 * Mock API functions - will be replaced with real API calls later
 */

/**
 * Get all uploads
 * @returns {Promise<Array<import('./types.js').Upload>>}
 */
export async function fetchUploads() {
  // Simulate network delay
  await new Promise(resolve => setTimeout(resolve, 100));
  return getUploads();
}

/**
 * Create a new upload
 * @param {Omit<import('./types.js').Upload, 'id' | 'createdAt'>} uploadData
 * @returns {Promise<import('./types.js').Upload>}
 */
export async function createUpload(uploadData) {
  // Simulate network delay
  await new Promise(resolve => setTimeout(resolve, 200));
  
  const upload = {
    ...uploadData,
    createdAt: new Date().toISOString(),
  };
  
  return addUpload(upload);
}

/**
 * Update an upload
 * @param {string} id
 * @param {Partial<import('./types.js').Upload>} updates
 * @returns {Promise<import('./types.js').Upload>}
 */
export async function updateUploadStatus(id, updates) {
  // Simulate network delay
  await new Promise(resolve => setTimeout(resolve, 150));
  
  return updateUpload(id, updates);
}

/**
 * Fetch AI-identified target companies (mock)
 * @returns {Promise<Array<{
 *  id: number,
 *  name: string,
 *  industry: string,
 *  location: string,
 *  headcount: number,
 *  score: number,
 *  description: string,
 *  featured: boolean
 * }>>}
 */
export async function fetchTargets() {
  // Simulate network delay
  await new Promise(resolve => setTimeout(resolve, 120));
  return companies;
}

export {};

