import './StatusBadge.css';

/**
 * @param {Object} props
 * @param {'uploaded' | 'processing' | 'done'} props.status
 */
function StatusBadge({ status }) {
  const statusClasses = {
    uploaded: 'badge-uploaded',
    processing: 'badge-processing',
    done: 'badge-done',
  };

  return (
    <span className={`badge ${statusClasses[status]}`}>
      {status}
    </span>
  );
}

export default StatusBadge;

