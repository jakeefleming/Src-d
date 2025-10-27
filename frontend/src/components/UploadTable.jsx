import { useState } from 'react';
import StatusBadge from './StatusBadge';
import Button from './Button';
import './UploadTable.css';

/**
 * @param {Object} props
 * @param {Array<import('../lib/types.js').Upload>} props.uploads
 * @param {(id: string) => void} props.onMarkDone
 */
function UploadTable({ uploads, onMarkDone }) {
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
              <tr key={upload.id}>
                <td className="font-medium">{upload.name}</td>
                <td>{upload.rowCount}</td>
                <td className="text-gray-600">{formatDate(upload.createdAt)}</td>
                <td>
                  <StatusBadge status={upload.status} />
                </td>
                <td>
                  {upload.status !== 'done' && (
                    <Button
                      variant="secondary"
                      className="btn-sm"
                      onClick={() => onMarkDone(upload.id)}
                    >
                      Mark Done
                    </Button>
                  )}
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

