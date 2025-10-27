import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import Header from '../components/Header';
import Button from '../components/Button';
import UploadTable from '../components/UploadTable';
import EmptyState from '../components/EmptyState';
import { fetchUploads, updateUploadStatus } from '../lib/api';
import './Dashboard.css';

function Dashboard() {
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
    <div className="dashboard">
      <Header />
      <main className="dashboard-main">
        <div className="dashboard-header">
          <div>
            <h1 className="dashboard-title">Dashboard</h1>
            <p className="dashboard-subtitle">
              Manage your conference uploads and track processing status
            </p>
          </div>
          <Button onClick={() => navigate('/upload')}>New Upload</Button>
        </div>

        <div className="dashboard-content">
          {loading ? (
            <div className="loading">Loading...</div>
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

export default Dashboard;

