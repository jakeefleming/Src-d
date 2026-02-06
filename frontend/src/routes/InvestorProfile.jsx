import { useState, useEffect } from 'react';
import Header from '../components/Header';
import Button from '../components/Button';
import './InvestorProfile.css';
import { useUserStore } from '../stores/userStore';
import { useAuthStore } from '../stores/authStore';
import { apiGetGmailAuthUrl, apiGetGmailStatus, apiDisconnectGmail } from '../lib/gmail.js';
import { apiGetOutlookAuthUrl, apiGetOutlookStatus, apiDisconnectOutlook } from '../lib/outlook.js';

function InvestorProfile() {
  const { user, loading, error, isEditing, setEditing, loadUser, updateLocal, addToArray, removeFromArray, saveUser } = useUserStore();
  const { user: authUser } = useAuthStore();
  const [newIndustry, setNewIndustry] = useState('');
  const [gmailStatus, setGmailStatus] = useState({ connected: false, email: null, loading: true });
  const [connectingGmail, setConnectingGmail] = useState(false);
  const [outlookStatus, setOutlookStatus] = useState({ connected: false, email: null, loading: true });
  const [connectingOutlook, setConnectingOutlook] = useState(false);

  useEffect(() => {
    // Always load user from API to get latest data
    // Sync from auth store first as a fallback if API fails
    if (authUser && !user) {
      useUserStore.setState({ user: authUser });
    }
    // Always try to load from API to get latest data
    if (!user || (authUser && user._id !== authUser._id)) {
      loadUser().catch(err => {
        console.error('Failed to load user:', err);
        // If API fails, use authUser as fallback
        if (authUser && !user) {
          useUserStore.setState({ user: authUser });
        }
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // Only run on mount

  // Load Gmail and Outlook status
  useEffect(() => {
    loadGmailStatus();
    loadOutlookStatus();
    
    // Check for OAuth callback parameters
    const params = new URLSearchParams(window.location.search);
    if (params.get('gmail_connected') === 'true') {
      loadGmailStatus();
      // Clean up URL
      window.history.replaceState({}, '', '/investor-profile');
    }
    if (params.get('gmail_error')) {
      const error = params.get('gmail_error');
      alert(`Gmail connection failed: ${error}`);
      window.history.replaceState({}, '', '/investor-profile');
    }
    if (params.get('outlook_connected') === 'true') {
      loadOutlookStatus();
      // Clean up URL
      window.history.replaceState({}, '', '/investor-profile');
    }
    if (params.get('outlook_error')) {
      const error = params.get('outlook_error');
      alert(`Outlook connection failed: ${error}`);
      window.history.replaceState({}, '', '/investor-profile');
    }
  }, []);

  async function loadGmailStatus() {
    try {
      setGmailStatus(prev => ({ ...prev, loading: true }));
      const status = await apiGetGmailStatus();
      setGmailStatus({
        connected: status.connected,
        email: status.email,
        loading: false,
      });
    } catch (err) {
      console.error('Failed to load Gmail status:', err);
      setGmailStatus({ connected: false, email: null, loading: false });
    }
  }

  async function handleConnectGmail() {
    try {
      setConnectingGmail(true);
      const { authUrl } = await apiGetGmailAuthUrl();
      window.location.href = authUrl;
    } catch (err) {
      console.error('Failed to get Gmail auth URL:', err);
      alert('Failed to connect Gmail. Please try again.');
      setConnectingGmail(false);
    }
  }

  async function handleDisconnectGmail() {
    if (!confirm('Are you sure you want to disconnect your Gmail account?')) {
      return;
    }
    try {
      await apiDisconnectGmail();
      await loadGmailStatus();
      alert('Gmail disconnected successfully');
    } catch (err) {
      console.error('Failed to disconnect Gmail:', err);
      alert('Failed to disconnect Gmail. Please try again.');
    }
  }

  async function loadOutlookStatus() {
    try {
      setOutlookStatus(prev => ({ ...prev, loading: true }));
      const status = await apiGetOutlookStatus();
      setOutlookStatus({
        connected: status.connected,
        email: status.email,
        loading: false,
      });
    } catch (err) {
      console.error('Failed to load Outlook status:', err);
      setOutlookStatus({ connected: false, email: null, loading: false });
    }
  }

  async function handleConnectOutlook() {
    try {
      setConnectingOutlook(true);
      const { authUrl } = await apiGetOutlookAuthUrl();
      window.location.href = authUrl;
    } catch (err) {
      console.error('Failed to get Outlook auth URL:', err);
      alert('Failed to connect Outlook. Please try again.');
      setConnectingOutlook(false);
    }
  }

  async function handleDisconnectOutlook() {
    if (!confirm('Are you sure you want to disconnect your Outlook account?')) {
      return;
    }
    try {
      await apiDisconnectOutlook();
      await loadOutlookStatus();
      alert('Outlook disconnected successfully');
    } catch (err) {
      console.error('Failed to disconnect Outlook:', err);
      alert('Failed to disconnect Outlook. Please try again.');
    }
  }

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    updateLocal(name, value);
  };

  // Helper functions for millions conversion
  const formatMillions = (value) => {
    if (!value || value === '') return '';
    const num = parseFloat(value);
    if (isNaN(num)) return '';
    return `${num}M`;
  };

  const parseMillions = (value) => {
    if (!value || value === '') return '';
    // Remove 'M' suffix if present
    const cleaned = value.replace(/M$/, '');
    const num = parseFloat(cleaned);
    return isNaN(num) ? '' : num.toString();
  };

  const addIndustry = () => {
    if (newIndustry.trim()) {
      addToArray('industries', newIndustry.trim());
      setNewIndustry('');
    }
  };

  const removeIndustry = (industry) => {
    removeFromArray('industries', industry);
  };

  const handleSave = async () => {
    try {
      await saveUser();
      alert('Profile saved successfully!');
    } catch (error) {
      console.error('Failed to save user', error);
      alert('Failed to save profile. Please try again.');
    }
  };

  const handleCancel = () => {
    loadUser();
    setEditing(false);
  };

  return (
    <div className="investor-profile-page">
      <Header />
      <main className="investor-profile-main">
        <div className="investor-profile-container">
          <div className="profile-hero">
            <h1 className="profile-hero-title">Investor Profile</h1>
            <p className="profile-hero-subtitle">
              Manage your company information and investment preferences
            </p>
          </div>

          <div className="profile-form-container">
            {error && (
              <div className="upload-error" style={{ marginBottom: '1rem' }}>
                {error}
              </div>
            )}
            {!isEditing && (
              <div className="profile-actions-header">
                <Button onClick={() => setEditing(true)}>
                  <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                  </svg>
                  Edit Profile
                </Button>
              </div>
            )}

            <div className="profile-section">
              <h2 className="section-title">Company Information</h2>

              <div className="form-group">
                <label htmlFor="companyName" className="form-label">
                  Company Name
                </label>
                <input
                  id="companyName"
                  name="companyName"
                  type="text"
                  value={user?.companyName || ''}
                  onChange={handleInputChange}
                  disabled={!isEditing}
                  className="form-input"
                  placeholder="Enter your company name"
                />
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label htmlFor="location" className="form-label">
                    Location
                  </label>
                  <input
                    id="location"
                    name="location"
                    type="text"
                  value={user?.location || ''}
                    onChange={handleInputChange}
                    disabled={!isEditing}
                    className="form-input"
                    placeholder="City, State"
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="companyHeadcount" className="form-label">
                    Company Headcount
                  </label>
                  <input
                    id="companyHeadcount"
                    name="companyHeadcount"
                    type="number"
                  value={user?.companyHeadcount || ''}
                    onChange={handleInputChange}
                    disabled={!isEditing}
                    className="form-input"
                    placeholder="Enter number of employees"
                    min="1"
                  />
                </div>
              </div>

              <div className="form-group">
                <label htmlFor="contactEmail" className="form-label">
                  Contact Email
                </label>
                <input
                  id="contactEmail"
                  name="contactEmail"
                  type="email"
                  value={user?.contactEmail || ''}
                  onChange={handleInputChange}
                  disabled={!isEditing}
                  className="form-input"
                  placeholder="Enter contact email"
                />
              </div>

              <div className="form-group">
                <label htmlFor="companyWebsite" className="form-label">
                  Company Website
                </label>
                <input
                  id="companyWebsite"
                  name="companyWebsite"
                  type="url"
                  value={user?.companyWebsite || ''}
                  onChange={handleInputChange}
                  disabled={!isEditing}
                  className="form-input"
                  placeholder="https://www.example.com"
                />
              </div>

              <div className="form-group">
                <label htmlFor="totalCapital" className="form-label">
                  Total Capital Under Management (Millions USD)
                </label>
                {isEditing ? (
                  <div className="input-with-suffix">
                    <input
                      id="totalCapital"
                      name="totalCapital"
                      type="number"
                      value={parseMillions(user?.totalCapital || '')}
                      onChange={(e) => {
                        const value = e.target.value;
                        updateLocal('totalCapital', value ? `${value}M` : '');
                      }}
                      className="form-input"
                      placeholder="Enter amount"
                      min="0"
                      step="0.1"
                    />
                    <span className="input-suffix">M</span>
                  </div>
                ) : (
                  <div className="form-display-value">
                    {user?.totalCapital ? formatMillions(parseMillions(user.totalCapital)) : 'Not specified'}
                  </div>
                )}
              </div>
            </div>

            <div className="profile-section">
              <h2 className="section-title">Email Integration</h2>
              
              <div className="form-group">
                <label className="form-label">Gmail Connection</label>
                {gmailStatus.loading ? (
                  <p className="text-gray-500">Loading...</p>
                ) : gmailStatus.connected ? (
                  <div className="flex items-center justify-between p-4 bg-green-50 border border-green-200 rounded-lg">
                    <div>
                      <p className="font-medium text-green-900">Connected to Gmail</p>
                      <p className="text-sm text-green-700">{gmailStatus.email}</p>
                    </div>
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={handleDisconnectGmail}
                    >
                      Disconnect
                    </Button>
                  </div>
                ) : (
                  <div className="p-4 bg-gray-50 border border-gray-200 rounded-lg">
                    <p className="text-gray-700 mb-3">
                      Connect your Gmail account to send outreach emails directly from the app.
                    </p>
                    <Button
                      type="button"
                      onClick={handleConnectGmail}
                      disabled={connectingGmail}
                    >
                      {connectingGmail ? 'Connecting...' : 'Connect Gmail'}
                    </Button>
                  </div>
                )}
              </div>

              <div className="form-group mt-4">
                <label className="form-label">Outlook Connection</label>
                {outlookStatus.loading ? (
                  <p className="text-gray-500">Loading...</p>
                ) : outlookStatus.connected ? (
                  <div className="flex items-center justify-between p-4 bg-green-50 border border-green-200 rounded-lg">
                    <div>
                      <p className="font-medium text-green-900">Connected to Outlook</p>
                      <p className="text-sm text-green-700">{outlookStatus.email}</p>
                    </div>
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={handleDisconnectOutlook}
                    >
                      Disconnect
                    </Button>
                  </div>
                ) : (
                  <div className="p-4 bg-gray-50 border border-gray-200 rounded-lg">
                    <p className="text-gray-700 mb-3">
                      Connect your Outlook account to send outreach emails directly from the app.
                    </p>
                    <Button
                      type="button"
                      onClick={handleConnectOutlook}
                      disabled={connectingOutlook}
                    >
                      {connectingOutlook ? 'Connecting...' : 'Connect Outlook'}
                    </Button>
                  </div>
                )}
              </div>
            </div>

            <div className="profile-section">
              <h2 className="section-title">Investment Preferences</h2>

              <div className="form-group">
                <label className="form-label">Industries of Interest</label>
                {isEditing && (
                  <div className="dynamic-input-group">
                    <input
                      type="text"
                      value={newIndustry}
                      onChange={(e) => setNewIndustry(e.target.value)}
                      className="form-input"
                      placeholder="Add an industry"
                      onKeyPress={(e) => e.key === 'Enter' && (e.preventDefault(), addIndustry())}
                    />
                    <Button type="button" onClick={addIndustry} variant="secondary">
                      Add
                    </Button>
                  </div>
                )}
                <div className="dynamic-list">
                  {(!user?.industries || user.industries.length === 0) ? (
                    <p className="empty-list">No industries added yet</p>
                  ) : (
                    user.industries.map((industry, index) => (
                      <div key={index} className="dynamic-item">
                        <span className="dynamic-item-text">{industry}</span>
                        {isEditing && (
                          <button
                            type="button"
                            onClick={() => removeIndustry(industry)}
                            className="dynamic-item-remove"
                          >
                            ×
                          </button>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Deal Size Range (Millions USD)</label>
                {isEditing ? (
                  <div className="range-input-group">
                    <div className="input-with-suffix">
                      <input
                        name="dealSizeMin"
                        type="number"
                        value={parseMillions(user?.dealSizeMin || '')}
                        onChange={(e) => {
                          const value = e.target.value;
                          updateLocal('dealSizeMin', value ? `${value}M` : '');
                        }}
                        className="form-input"
                        placeholder="Min amount"
                        min="0"
                        step="0.1"
                      />
                      <span className="input-suffix">M</span>
                    </div>
                    <span className="range-separator">to</span>
                    <div className="input-with-suffix">
                      <input
                        name="dealSizeMax"
                        type="number"
                        value={parseMillions(user?.dealSizeMax || '')}
                        onChange={(e) => {
                          const value = e.target.value;
                          updateLocal('dealSizeMax', value ? `${value}M` : '');
                        }}
                        className="form-input"
                        placeholder="Max amount"
                        min="0"
                        step="0.1"
                      />
                      <span className="input-suffix">M</span>
                    </div>
                  </div>
                ) : (
                  <div className="form-display-value">
                    {user?.dealSizeMin || user?.dealSizeMax 
                      ? `${user?.dealSizeMin ? formatMillions(parseMillions(user.dealSizeMin)) : 'Not specified'} to ${user?.dealSizeMax ? formatMillions(parseMillions(user.dealSizeMax)) : 'Not specified'}`
                      : 'Not specified'
                    }
                  </div>
                )}
              </div>

              <div className="form-group">
                <label htmlFor="stageOfFocus" className="form-label">
                  Stage of Focus
                </label>
                <select
                  id="stageOfFocus"
                  name="stageOfFocus"
                  value={user?.stageOfFocus || ''}
                  onChange={handleInputChange}
                  disabled={!isEditing}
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
                <label htmlFor="holdingPeriod" className="form-label">
                  Holding Period Preference
                </label>
                <input
                  id="holdingPeriod"
                  name="holdingPeriod"
                  type="text"
                  value={user?.holdingPeriod || ''}
                  onChange={handleInputChange}
                  disabled={!isEditing}
                  className="form-input"
                  placeholder="e.g., 3-5 years, 5-7 years"
                />
              </div>
            </div>

            {isEditing && (
              <div className="form-actions">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={handleCancel}
                  disabled={loading}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  onClick={handleSave}
                  disabled={loading}
                >
                  {loading ? 'Saving...' : 'Save Changes'}
                </Button>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

export default InvestorProfile;
