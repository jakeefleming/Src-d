import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import Header from '../components/Header';
import Button from '../components/Button';
import UploadTable from '../components/UploadTable';
import EmptyState from '../components/EmptyState';
import { useUserStore } from '../stores/userStore';
import { apiListUploads, apiUpdateUpload } from '../lib/uploads.js';
import './Uploads.css';

function Uploads() {
  const navigate = useNavigate();
  const [uploads, setUploads] = useState([]);
  const { ensureUser } = useUserStore();
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadUploads();
  }, []);

  const loadUploads = async () => {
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
  };

  const handleMarkDone = async (id) => {
    if (confirm('Mark this upload as done?')) {
      try {
        const ensured = await ensureUser();
        await apiUpdateUpload(ensured._id, id, { status: 'done' });
        await loadUploads();
      } catch (error) {
        console.error('Failed to update upload:', error);
        alert('Failed to update upload. Please try again.');
      }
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
              Manage your conference CSVs and track processing status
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
            <UploadTable uploads={uploads} onMarkDone={handleMarkDone} />
          )}
        </div>
      </main>
    </div>
  );
}

export default Uploads;

