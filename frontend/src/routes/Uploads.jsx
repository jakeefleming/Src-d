import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import Header from '../components/Header';
import Button from '../components/Button';
import UploadTable from '../components/UploadTable';
import EmptyState from '../components/EmptyState';
import { fetchUploads, updateUploadStatus } from '../lib/api';
import './Uploads.css';

function Uploads() {
  const navigate = useNavigate();
  const [uploads, setUploads] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadUploads();
  }, []);

  const loadUploads = async () => {
    try {
      const data = await fetchUploads();
      // Sort by created date descending
      data.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      setUploads(data);
    } catch (error) {
      console.error('Failed to load uploads:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleMarkDone = async (id) => {
    if (confirm('Mark this upload as done?')) {
      try {
        await updateUploadStatus(id, { status: 'done' });
        loadUploads();
      } catch (error) {
        console.error('Failed to update upload:', error);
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

