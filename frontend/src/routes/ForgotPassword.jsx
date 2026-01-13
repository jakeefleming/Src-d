import { useState } from 'react';
import { Link } from 'react-router-dom';
import { httpPost } from '../lib/http.js';
import Button from '../components/Button';
import './Auth.css';

function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');
    setLoading(true);
    try {
      const res = await httpPost('/api/auth/forgot-password', { email });
      setMessage(res?.message || 'Check your email for reset instructions.');
    } catch (err) {
      setError(err.message || 'Unable to process request');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-container">
        <div className="auth-header">
          <h1 className="auth-title">Forgot Password</h1>
          <p className="auth-subtitle">Enter your email to reset your password</p>
        </div>

        {error && <div className="auth-error">{error}</div>}
        {message && (
          <div className="auth-success">
            {message}
            {message.includes('sent') && (
              <div style={{ marginTop: '10px', fontSize: '14px', color: '#666' }}>
                <p>Check your email for the reset link. If you don't see it, check your spam folder.</p>
                {message.includes('not configured') && (
                  <p style={{ marginTop: '10px', padding: '10px', backgroundColor: '#f0f0f0', borderRadius: '4px' }}>
                    <strong>Development Mode:</strong> Email service not configured. Check the server console for the reset link.
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        <form onSubmit={handleSubmit} className="auth-form">
          <div className="form-group">
            <label htmlFor="email" className="form-label">Email</label>
            <input
              id="email"
              name="email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="form-input"
              placeholder="your@email.com"
            />
          </div>

          <div className="auth-actions">
            <Button type="submit" disabled={loading} className="w-full">
              {loading ? 'Sending...' : 'Send reset link'}
            </Button>
          </div>

          <div className="auth-footer">
            <p className="auth-footer-text">
              Remembered your password?{' '}
              <Link to="/login" className="auth-link">
                Back to login
              </Link>
            </p>
          </div>
        </form>
      </div>
    </div>
  );
}

export default ForgotPassword;
