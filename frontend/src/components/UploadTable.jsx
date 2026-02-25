import { useNavigate } from 'react-router-dom';
import StatusBadge from './StatusBadge';
import Button from './Button';
import './UploadTable.css';
import { getUploadFileContent } from '../lib/storage';
import { useUserStore } from '../stores/userStore';

/**
 * @param {Object} props
 * @param {Array<import('../lib/types.js').Upload>} props.uploads
 * @param {(id: string) => void} props.onDelete
 */
function UploadTable({ uploads, onDelete }) {
  const formatDate = (dateString) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now - date;
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMins / 60);
    const diffDays = Math.floor(diffHours / 24);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins} min ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    return date.toLocaleDateString();
  };

  return (
    <div className="upload-table-container">
      <div className="overflow-x-auto">
        <table className="upload-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Rows</th>
              <th>Created</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {uploads.map((upload) => (
              <tr key={upload._id || upload.id}>
                <td className="font-medium">{upload.name}</td>
                <td>{upload.rowCount}</td>
                <td className="text-gray-600">{formatDate(upload.createdAt)}</td>
                <td>
                  <StatusBadge status={upload.status} />
                </td>
                <td>
                  <div className="upload-actions-cell flex items-center gap-2">
                    {upload.status === 'done' && (
                      <>
                        {upload.processingResults && upload.processingResults.length > 0 && (
                          <ResultsButton upload={upload} />
                        )}
                        <DownloadButton upload={upload} />
                      </>
                    )}
                    <button
                      onClick={() => onDelete(upload._id || upload.id)}
                      className="p-1.5 text-gray-400 hover:text-red-500 transition-colors"
                      aria-label="Delete upload"
                      title="Delete upload"
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                      </svg>
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default UploadTable;

function ResultsButton({ upload }) {
  const navigate = useNavigate();
  const id = upload._id || upload.id;
  
  return (
    <Button
      variant="primary"
      className="btn-sm mr-2"
      onClick={() => navigate(`/uploads/${id}/results`)}
    >
      Results
    </Button>
  );
}

function DownloadButton({ upload }) {
  const { ensureUser } = useUserStore();
  async function onDownload() {
    const id = upload._id || upload.id;
    let csvText = '';
    try {
      const ensured = await ensureUser();
      const url = `/api/users/${ensured._id}/uploads/${id}/download`;
      const baseURL = import.meta?.env?.VITE_API_URL || 'http://localhost:4000';
      const token = localStorage.getItem('authToken');
      const headers = {};
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }
      const res = await fetch(`${baseURL}${url}`, { credentials: 'include', headers });
      if (res.ok) {
        csvText = await res.text();
      }
    } catch {
      // Ignore download errors; we'll fall back to local storage cache below.
    }
    if (!csvText) {
      csvText = getUploadFileContent(id);
    }
    if (!csvText) {
      csvText = 'name\n' + (upload.name || 'upload') + '\n';
    }
    const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
    const urlObj = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = urlObj;
    const base = upload.originalFileName || (upload.name || 'upload') + '.csv';
    a.download = base;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(urlObj);
  }

  return (
    <Button variant="secondary" className="btn-sm" onClick={onDownload}>
      Download
    </Button>
  );
}

