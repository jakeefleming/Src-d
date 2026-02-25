import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Header from '../components/Header';
import Button from '../components/Button';
import { useUserStore } from '../stores/userStore';
import { apiCreateUpload, apiProcessCSV, apiUpdateUpload } from '../lib/uploads.js';
import { setUploadFileContent } from '../lib/storage';
import './Upload.css';

function Upload() {
  const navigate = useNavigate();
  const { ensureUser } = useUserStore();
  const [file, setFile] = useState(null);
  const [fileName, setFileName] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [processingResults, setProcessingResults] = useState(null);
  const [progress, setProgress] = useState(0);
  const [currentStage, setCurrentStage] = useState('');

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

      // Process CSV with Python script
      setProcessing(true);
      setProgress(0);
      setCurrentStage('Initializing...');
      
      let progressInterval = null;
      
      // Simulate progress updates
      progressInterval = setInterval(() => {
        setProgress((prev) => {
          if (prev >= 90) return prev; // Don't go to 100% until done
          const newProgress = prev + Math.random() * 5; // Increment by 0-5%
          
          // Update stage based on progress
          if (newProgress < 20) {
            setCurrentStage('Uploading and parsing CSV...');
          } else if (newProgress < 40) {
            setCurrentStage('Starting web crawling...');
          } else if (newProgress < 60) {
            setCurrentStage('Crawling company websites...');
          } else if (newProgress < 80) {
            setCurrentStage('Analyzing with AI...');
          } else {
            setCurrentStage('Finalizing results...');
          }
          
          return newProgress;
        });
      }, 500);
      
      try {
        const processResult = await apiProcessCSV(text, {
          limit: 17,
          renderJs: true,
          maxPages: 5,
          maxDepth: 1,
          delay: 0.01,
          llmMaxTokens: 800,  // Reduced from 1200 for faster LLM responses
          llmContextChars: 12000,  // Reduced from 20000 for faster processing
        });
        
        if (progressInterval) {
          clearInterval(progressInterval);
          progressInterval = null;
        }
        setProgress(100);
        setCurrentStage('Complete!');
        
        setProcessingResults(processResult);
        console.log('Processing complete:', processResult);
        
        // Save processing results to the upload
        const uploadId = created?._id || created?.id;
        if (uploadId) {
          try {
            await apiUpdateUpload(ensured._id, uploadId, {
              processingResults: processResult.results,
              status: 'done',
            });
          } catch (updateError) {
            console.error('Failed to save processing results:', updateError);
          }
        }
        
        // Success - navigate back to uploads page after a short delay
        setTimeout(() => {
          navigate('/uploads');
        }, 2000);
      } catch (processError) {
        if (progressInterval) {
          clearInterval(progressInterval);
          progressInterval = null;
        }
        console.error('CSV processing error:', processError);
        
        // Update upload status to indicate processing failed
        const uploadId = created?._id || created?.id;
        if (uploadId) {
          try {
            await apiUpdateUpload(ensured._id, uploadId, {
              status: 'uploaded', // Keep as uploaded since processing failed
            });
          } catch (updateError) {
            console.error('Failed to update upload status:', updateError);
          }
        }
        
        // Show user-friendly error message
        let errorMessage = 'Upload created but processing failed. ';
        if (processError.message?.includes('externally-managed-environment')) {
          errorMessage += 'Python dependencies installation failed. Please install dependencies manually or contact support.';
        } else {
          errorMessage += processError.message || 'Unknown error occurred.';
        }
        
        setError(errorMessage);
        setProcessing(false);
        setProgress(0);
        setCurrentStage('');
        // Still navigate to uploads page even if processing fails
        setTimeout(() => {
          navigate('/uploads');
        }, 3000); // Give user time to read the error
      }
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
            Upload a CSV to pull company details and compare them to your investment thesis.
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
              {processing && (
                <div className="upload-processing">
                  <div className="upload-progress-container">
                    <div className="upload-progress-header">
                      <p className="upload-progress-title">{currentStage || 'Processing...'}</p>
                      <span className="upload-progress-percent">{Math.round(progress)}%</span>
                    </div>
                    <div className="upload-progress-bar-container">
                      <div 
                        className="upload-progress-bar"
                        style={{ width: `${Math.min(progress, 100)}%` }}
                      />
                    </div>
                    <p className="upload-processing-note">This may take a few minutes. Please don't close this page.</p>
                  </div>
                </div>
              )}
              {processingResults && (
                <div className="upload-success">
                  <p>✅ Processing complete! Found {processingResults.count} companies.</p>
                </div>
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
                {submitting ? 'Creating...' : 'Get Results'}
              </Button>
            </div>
          </form>
        </div>
      </main>
    </div>
  );
}

export default Upload;

