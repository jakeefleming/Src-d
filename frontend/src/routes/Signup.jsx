import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuthStore } from '../stores/authStore';
import Button from '../components/Button';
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
            <Button type="submit" disabled={loading} className="w-full">
              {loading ? 'Creating Account...' : 'Create Account'}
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

