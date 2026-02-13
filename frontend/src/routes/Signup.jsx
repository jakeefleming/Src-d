import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuthStore } from '../stores/authStore';
import Button from '../components/Button';
import { apiGetGoogleSignInUrl, apiGetMicrosoftSignInUrl } from '../lib/auth.js';
import './Auth.css';

function Signup() {
  const navigate = useNavigate();
  const { signup, loading, error } = useAuthStore();
  const [formData, setFormData] = useState({
    email: '',
    password: '',
    confirmPassword: '',
    companyName: '',
    location: '',
    contactEmail: '',
    companyWebsite: '',
    companyHeadcount: '',
    totalCapital: '',
    dealSizeMin: '',
    dealSizeMax: '',
    stageOfFocus: '',
    holdingPeriod: '',
  });
  const [formError, setFormError] = useState('');
  const [googleLoading, setGoogleLoading] = useState(false);
  const [microsoftLoading, setMicrosoftLoading] = useState(false);

  // Helper functions for millions conversion
  const parseMillions = (value) => {
    if (!value || value === '') return '';
    // Remove 'M' suffix if present
    const cleaned = value.replace(/M$/, '');
    const num = parseFloat(cleaned);
    return isNaN(num) ? '' : num.toString();
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
    setFormError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');

    if (formData.password !== formData.confirmPassword) {
      setFormError('Passwords do not match');
      return;
    }

    if (formData.password.length < 6) {
      setFormError('Password must be at least 6 characters');
      return;
    }

    try {
      const { confirmPassword: _confirmPassword, ...signupData } = formData;
      await signup(signupData);
      navigate('/');
    } catch {
      // Error is handled by store
    }
  };

  const handleGoogleSignIn = async () => {
    try {
      setGoogleLoading(true);
      const { authUrl } = await apiGetGoogleSignInUrl();
      window.location.href = authUrl;
    } catch (err) {
      console.error('Failed to initiate Google Sign-In:', err);
      setGoogleLoading(false);
    }
  };

  const handleMicrosoftSignIn = async () => {
    try {
      setMicrosoftLoading(true);
      const { authUrl } = await apiGetMicrosoftSignInUrl();
      window.location.href = authUrl;
    } catch (err) {
      console.error('Failed to initiate Microsoft Sign-In:', err);
      setMicrosoftLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-container">
        <div className="auth-header">
          <h1 className="auth-title">Create Account</h1>
          <p className="auth-subtitle">Sign up to get started with Src'd</p>
        </div>

        {(error || formError) && (
          <div className="auth-error">
            {error || formError}
          </div>
        )}

        <form onSubmit={handleSubmit} className="auth-form">
          <div className="auth-section">
            <h2 className="auth-section-title">Account Information</h2>
            
            <div className="form-group">
              <label htmlFor="email" className="form-label">Email *</label>
              <input
                id="email"
                name="email"
                type="email"
                required
                value={formData.email}
                onChange={handleChange}
                className="form-input"
                placeholder="your@email.com"
              />
            </div>

            <div className="form-group">
              <label htmlFor="password" className="form-label">Password *</label>
              <input
                id="password"
                name="password"
                type="password"
                required
                minLength={6}
                value={formData.password}
                onChange={handleChange}
                className="form-input"
                placeholder="At least 6 characters"
              />
            </div>

            <div className="form-group">
              <label htmlFor="confirmPassword" className="form-label">Confirm Password *</label>
              <input
                id="confirmPassword"
                name="confirmPassword"
                type="password"
                required
                value={formData.confirmPassword}
                onChange={handleChange}
                className="form-input"
                placeholder="Re-enter password"
              />
            </div>
          </div>

          <div className="auth-section">
            <h2 className="auth-section-title">Company Information</h2>

            <div className="form-group">
              <label htmlFor="companyName" className="form-label">Company Name</label>
              <input
                id="companyName"
                name="companyName"
                type="text"
                value={formData.companyName}
                onChange={handleChange}
                className="form-input"
                placeholder="Your company name"
              />
            </div>

            <div className="form-row">
              <div className="form-group">
                <label htmlFor="location" className="form-label">Location</label>
                <input
                  id="location"
                  name="location"
                  type="text"
                  value={formData.location}
                  onChange={handleChange}
                  className="form-input"
                  placeholder="City, State"
                />
              </div>

              <div className="form-group">
                <label htmlFor="companyHeadcount" className="form-label">Headcount</label>
                <input
                  id="companyHeadcount"
                  name="companyHeadcount"
                  type="number"
                  min="1"
                  value={formData.companyHeadcount}
                  onChange={handleChange}
                  className="form-input"
                  placeholder="Number of employees"
                />
              </div>
            </div>

            <div className="form-group">
              <label htmlFor="contactEmail" className="form-label">Contact Email</label>
              <input
                id="contactEmail"
                name="contactEmail"
                type="email"
                value={formData.contactEmail}
                onChange={handleChange}
                className="form-input"
                placeholder="contact@company.com"
              />
            </div>

            <div className="form-group">
              <label htmlFor="companyWebsite" className="form-label">Company Website</label>
              <input
                id="companyWebsite"
                name="companyWebsite"
                type="url"
                value={formData.companyWebsite}
                onChange={handleChange}
                className="form-input"
                placeholder="https://www.example.com"
              />
            </div>

            <div className="form-group">
              <label htmlFor="totalCapital" className="form-label">Total Capital (Millions USD)</label>
              <div className="input-with-suffix">
                <input
                  id="totalCapital"
                  name="totalCapital"
                  type="number"
                  min="0"
                  step="0.1"
                  value={parseMillions(formData.totalCapital)}
                  onChange={(e) => {
                    const value = e.target.value;
                    setFormData(prev => ({
                      ...prev,
                      totalCapital: value ? `${value}M` : ''
                    }));
                  }}
                  className="form-input"
                  placeholder="Enter amount"
                />
                <span className="input-suffix">M</span>
              </div>
            </div>
          </div>

          <div className="auth-section">
            <h2 className="auth-section-title">Investment Preferences</h2>

            <div className="form-group">
              <label htmlFor="dealSizeMin" className="form-label">Deal Size Range (Millions USD)</label>
              <div className="range-input-group">
                <div className="input-with-suffix">
                  <input
                    name="dealSizeMin"
                    type="number"
                    min="0"
                    step="0.1"
                    value={parseMillions(formData.dealSizeMin)}
                    onChange={(e) => {
                      const value = e.target.value;
                      setFormData(prev => ({
                        ...prev,
                        dealSizeMin: value ? `${value}M` : ''
                      }));
                    }}
                    className="form-input"
                    placeholder="Min"
                  />
                  <span className="input-suffix">M</span>
                </div>
                <span className="range-separator">to</span>
                <div className="input-with-suffix">
                  <input
                    name="dealSizeMax"
                    type="number"
                    min="0"
                    step="0.1"
                    value={parseMillions(formData.dealSizeMax)}
                    onChange={(e) => {
                      const value = e.target.value;
                      setFormData(prev => ({
                        ...prev,
                        dealSizeMax: value ? `${value}M` : ''
                      }));
                    }}
                    className="form-input"
                    placeholder="Max"
                  />
                  <span className="input-suffix">M</span>
                </div>
              </div>
            </div>

            <div className="form-group">
              <label htmlFor="stageOfFocus" className="form-label">Stage of Focus</label>
              <select
                id="stageOfFocus"
                name="stageOfFocus"
                value={formData.stageOfFocus}
                onChange={handleChange}
                className="form-input"
              >
                <option value="">Select stage</option>
                <option value="growth">Growth</option>
                <option value="buyout">Buyout</option>
                <option value="recap">Recap</option>
                <option value="early-stage">Early Stage</option>
                <option value="other">Other</option>
              </select>
            </div>

            <div className="form-group">
              <label htmlFor="holdingPeriod" className="form-label">Holding Period</label>
              <input
                id="holdingPeriod"
                name="holdingPeriod"
                type="text"
                value={formData.holdingPeriod}
                onChange={handleChange}
                className="form-input"
                placeholder="e.g., 3-5 years"
              />
            </div>
          </div>

          <div className="auth-actions">
            <Button type="submit" disabled={loading || googleLoading || microsoftLoading} className="w-full">
              {loading ? 'Creating Account...' : 'Create Account'}
            </Button>
            
            <div className="relative my-4">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-gray-300"></div>
              </div>
              <div className="relative flex justify-center text-sm">
                <span className="px-2 bg-white text-gray-500">Or continue with</span>
              </div>
            </div>

            <Button
              type="button"
              variant="secondary"
              onClick={handleGoogleSignIn}
              disabled={loading || googleLoading || microsoftLoading}
              className="w-full flex items-center justify-center gap-2"
            >
              {googleLoading ? (
                'Connecting...'
              ) : (
                <>
                  <svg className="w-5 h-5" viewBox="0 0 24 24">
                    <path
                      fill="currentColor"
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                    />
                    <path
                      fill="currentColor"
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    />
                    <path
                      fill="currentColor"
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                    />
                    <path
                      fill="currentColor"
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                    />
                  </svg>
                  Sign up with Google
                </>
              )}
            </Button>

            <Button
              type="button"
              variant="secondary"
              onClick={handleMicrosoftSignIn}
              disabled={loading || googleLoading || microsoftLoading}
              className="w-full flex items-center justify-center gap-2"
            >
              {microsoftLoading ? (
                'Connecting...'
              ) : (
                <>
                  <svg className="w-5 h-5" viewBox="0 0 23 23" fill="none">
                    <path fill="#F25022" d="M0 0h11v11H0z"/>
                    <path fill="#7FBA00" d="M12 0h11v11H12z"/>
                    <path fill="#00A4EF" d="M0 12h11v11H0z"/>
                    <path fill="#FFB900" d="M12 12h11v11H12z"/>
                  </svg>
                  Sign up with Microsoft
                </>
              )}
            </Button>
          </div>

          <div className="auth-footer">
            <p className="auth-footer-text">
              Already have an account?{' '}
              <Link to="/login" className="auth-link">
                Log in
              </Link>
            </p>
          </div>
        </form>
      </div>
    </div>
  );
}

export default Signup;

