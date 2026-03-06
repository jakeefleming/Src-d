import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import Header from '../components/Header';
import Button from '../components/Button';
import UploadTable from '../components/UploadTable';
import EmptyState from '../components/EmptyState';
import { useUserStore } from '../stores/userStore';
import { useTargetStore } from '../stores/targetStore';
import { apiListUploads, apiDeleteUpload } from '../lib/uploads.js';
import './Uploads.css';

function Uploads() {
  const navigate = useNavigate();
  const [uploads, setUploads] = useState([]);
  const { ensureUser } = useUserStore();
  const [loading, setLoading] = useState(true);
  const { loadTargets, loadTopTargets, loadPipelineTargets } = useTargetStore();

  const loadUploads = useCallback(async () => {
    try {
      const ensured = await ensureUser();
      const data = await apiListUploads(ensured._id);
      // Backend already sorts by createdAt descending
      setUploads(data);
    } catch (error) {
      console.error('Failed to load uploads:', error);
      setUploads([]);
    } finally {
      setLoading(false);
    }
  }, [ensureUser]);

  useEffect(() => {
    loadUploads();
  }, [loadUploads]);

  // Poll uploads while any are processing so status updates without navigation.
  useEffect(() => {
    if (!uploads.some((u) => u?.status === 'processing')) return;
    const intervalId = setInterval(() => {
      loadUploads().catch(() => {});
    }, 5000);
    return () => clearInterval(intervalId);
  }, [uploads, loadUploads]);

  const refreshTargets = async () => {
    try {
      await Promise.all([
        loadTargets().catch(() => {}),
        loadTopTargets().catch(() => {}),
        loadPipelineTargets().catch(() => {}),
      ]);
    } catch {
      // Ignore refresh errors
    }
  };

  const handleDelete = async (id) => {
    const confirmed = confirm(
      'Are you sure you want to delete this upload? This will also delete all targets that were created from this upload. This action cannot be undone.'
    );
    
    if (!confirmed) return;
    
    try {
      const ensured = await ensureUser();
      const result = await apiDeleteUpload(ensured._id, id);
      await loadUploads();
      await refreshTargets();
      alert(`Upload deleted successfully. ${result.targetsDeleted || 0} associated targets were also deleted.`);
    } catch (error) {
      console.error('Failed to delete upload:', error);
      alert('Failed to delete upload. Please try again.');
    }
  };

  return (
    <div className="uploads-page">
      <Header />
      <main className="uploads-main">
        <div className="uploads-header">
          <div>
            <h1 className="uploads-title">Uploads</h1>
            <p className="uploads-subtitle">
              Upload a CSV of target company names to score them against your investment thesis and pull key details.
            </p>
          </div>
          <Button onClick={() => navigate('/upload')}>
            <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
            </svg>
            New Upload
          </Button>
        </div>

        <div className="uploads-content">
          {loading ? (
            <div className="loading-container">
              <div className="loading-spinner"></div>
              <p className="loading-text">Loading...</p>
            </div>
          ) : uploads.length === 0 ? (
            <EmptyState />
          ) : (
            <UploadTable uploads={uploads} onDelete={handleDelete} />
          )}
        </div>
      </main>
    </div>
  );
}

export default Uploads;

