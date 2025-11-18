import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Header from '../components/Header';
import Button from '../components/Button';
import { useUserStore } from '../stores/userStore';
import { apiCreateUpload } from '../lib/uploads.js';
import { setUploadFileContent } from '../lib/storage';
import './Upload.css';

function Upload() {
  const navigate = useNavigate();
  const { ensureUser } = useUserStore();
  const [file, setFile] = useState(null);
  const [fileName, setFileName] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleFileChange = (e) => {
    const selectedFile = e.target.files?.[0];
    setError('');

    if (!selectedFile) {
      setFile(null);
      setFileName('');
      return;
    }

    // Validate CSV MIME type
    const validTypes = [
      'text/csv',
      'application/vnd.ms-excel',
      'text/plain',
    ];
    
    const isValidType = validTypes.includes(selectedFile.type) || 
                        selectedFile.name.endsWith('.csv');

    if (!isValidType) {
      setError('Please select a CSV file');
      setFile(null);
      setFileName('');
      return;
    }

    setFile(selectedFile);
    setFileName(selectedFile.name);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (!file) {
      setError('Please select a file');
      return;
    }

    setSubmitting(true);

    try {
      // Generate a friendly name from the filename
      const friendlyName = file.name.replace('.csv', '').replace(/_/g, ' ');
      
      // Generate fake row count (80-250)
      const fakeRowCount = Math.floor(Math.random() * (250 - 80 + 1)) + 80;

      const ensured = await ensureUser();
      const text = await file.text();
      const created = await apiCreateUpload(ensured._id, {
        name: friendlyName,
        originalFileName: file.name,
        rowCount: fakeRowCount,
        status: 'uploaded',
        fileContent: text,
        contentType: file.type || 'text/csv',
        size: file.size || text.length,
      });
      try {
        const id = created?._id || created?.id;
        if (id) setUploadFileContent(id, text);
      } catch {
        // Ignore error
      }

      // Success - navigate back to uploads page
      navigate('/uploads');
    } catch (error) {
      setError('Failed to create upload. Please try again.');
      console.error('Upload error:', error);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="upload-page">
      <Header />
      <main className="upload-main">
        <div className="upload-container">
          <h1 className="upload-title">Upload CSV</h1>
          <p className="upload-subtitle">
            Select a CSV file to create a new upload
          </p>

          <form onSubmit={handleSubmit} className="upload-form">
            <div className="upload-form-group">
              <label htmlFor="file-input" className="upload-label">
                Select CSV File
              </label>
              <input
                id="file-input"
                type="file"
                accept=".csv"
                onChange={handleFileChange}
                className="upload-input"
              />
              {fileName && (
                <div className="upload-file-preview">
                  <svg
                    className="w-5 h-5 text-green-600"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                    />
                  </svg>
                  <span className="upload-file-name">{fileName}</span>
                </div>
              )}
              {error && (
                <div className="upload-error">{error}</div>
              )}
            </div>

            <div className="upload-actions">
              <Button
                type="button"
                variant="secondary"
                onClick={() => navigate('/')}
                disabled={submitting}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={!file || submitting}
              >
                {submitting ? 'Creating...' : 'Create Upload'}
              </Button>
            </div>
          </form>
        </div>
      </main>
    </div>
  );
}

export default Upload;

