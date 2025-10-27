import { Link } from 'react-router-dom';
import Button from './Button';
import './EmptyState.css';

function EmptyState() {
  return (
    <div className="empty-state">
      <div className="empty-state-content">
        <div className="empty-state-icon">
          <svg
            className="w-16 h-16 text-gray-400"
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
        </div>
        <h3 className="empty-state-title">No uploads yet</h3>
        <p className="empty-state-description">
          Get started by uploading your first conference CSV
        </p>
        <Link to="/upload">
          <Button>Upload Your First CSV</Button>
        </Link>
      </div>
    </div>
  );
}

export default EmptyState;

