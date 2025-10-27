import { useState, useEffect } from 'react';
import Header from '../components/Header';
import Button from '../components/Button';
import './InvestorProfile.css';

function InvestorProfile() {
  const [formData, setFormData] = useState({
    companyName: '',
    companyHeadcount: '',
    totalCapital: '',
    location: '',
    contactEmail: '',
    companyWebsite: '',
    dealSizeMin: '',
    dealSizeMax: '',
    stageOfFocus: '',
    holdingPeriod: '',
    industries: [],
    currentAssets: [],
    recentExits: []
  });
  const [newIndustry, setNewIndustry] = useState('');
  const [newAsset, setNewAsset] = useState('');
  const [newExit, setNewExit] = useState('');
  const [isEditing, setIsEditing] = useState(false);
  const [saving, setSaving] = useState(false);

  // Load saved data on component mount
  useEffect(() => {
    const savedData = localStorage.getItem('investorProfile');
    if (savedData) {
      try {
        const parsed = JSON.parse(savedData);
        setFormData(parsed);
      } catch (error) {
        console.error('Failed to parse saved profile data:', error);
      }
    }
  }, []);

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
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
    if (newIndustry.trim() && !formData.industries.includes(newIndustry.trim())) {
      setFormData(prev => ({
        ...prev,
        industries: [...prev.industries, newIndustry.trim()]
      }));
      setNewIndustry('');
    }
  };

  const removeIndustry = (industry) => {
    setFormData(prev => ({
      ...prev,
      industries: prev.industries.filter(i => i !== industry)
    }));
  };

  const addAsset = () => {
    if (newAsset.trim() && !formData.currentAssets.includes(newAsset.trim())) {
      setFormData(prev => ({
        ...prev,
        currentAssets: [...prev.currentAssets, newAsset.trim()]
      }));
      setNewAsset('');
    }
  };

  const removeAsset = (asset) => {
    setFormData(prev => ({
      ...prev,
      currentAssets: prev.currentAssets.filter(a => a !== asset)
    }));
  };

  const addExit = () => {
    if (newExit.trim() && !formData.recentExits.includes(newExit.trim())) {
      setFormData(prev => ({
        ...prev,
        recentExits: [...prev.recentExits, newExit.trim()]
      }));
      setNewExit('');
    }
  };

  const removeExit = (exit) => {
    setFormData(prev => ({
      ...prev,
      recentExits: prev.recentExits.filter(e => e !== exit)
    }));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      // Save to localStorage (in a real app, this would be an API call)
      localStorage.setItem('investorProfile', JSON.stringify(formData));
      setIsEditing(false);
      // Show success message (you could add a toast notification here)
      alert('Profile saved successfully!');
    } catch (error) {
      console.error('Failed to save profile:', error);
      alert('Failed to save profile. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = () => {
    // Reload from localStorage to revert changes
    const savedData = localStorage.getItem('investorProfile');
    if (savedData) {
      try {
        const parsed = JSON.parse(savedData);
        setFormData(parsed);
      } catch (error) {
        console.error('Failed to parse saved profile data:', error);
      }
    }
    setIsEditing(false);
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
            {!isEditing && (
              <div className="profile-actions-header">
                <Button onClick={() => setIsEditing(true)}>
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
                  value={formData.companyName}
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
                    value={formData.location}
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
                    value={formData.companyHeadcount}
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
                  value={formData.contactEmail}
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
                  value={formData.companyWebsite}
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
                      min="0"
                      step="0.1"
                    />
                    <span className="input-suffix">M</span>
                  </div>
                ) : (
                  <div className="form-display-value">
                    {formData.totalCapital ? formatMillions(parseMillions(formData.totalCapital)) : 'Not specified'}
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
                  {formData.industries.length === 0 ? (
                    <p className="empty-list">No industries added yet</p>
                  ) : (
                    formData.industries.map((industry, index) => (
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
                        value={parseMillions(formData.dealSizeMin)}
                        onChange={(e) => {
                          const value = e.target.value;
                          setFormData(prev => ({
                            ...prev,
                            dealSizeMin: value ? `${value}M` : ''
                          }));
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
                        value={parseMillions(formData.dealSizeMax)}
                        onChange={(e) => {
                          const value = e.target.value;
                          setFormData(prev => ({
                            ...prev,
                            dealSizeMax: value ? `${value}M` : ''
                          }));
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
                    {formData.dealSizeMin || formData.dealSizeMax 
                      ? `${formData.dealSizeMin ? formatMillions(parseMillions(formData.dealSizeMin)) : 'Not specified'} to ${formData.dealSizeMax ? formatMillions(parseMillions(formData.dealSizeMax)) : 'Not specified'}`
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
                  value={formData.stageOfFocus}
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
                  value={formData.holdingPeriod}
                  onChange={handleInputChange}
                  disabled={!isEditing}
                  className="form-input"
                  placeholder="e.g., 3-5 years, 5-7 years"
                />
              </div>
            </div>

            <div className="profile-section">
              <h2 className="section-title">Current Portfolio</h2>

              <div className="form-group">
                <label className="form-label">Current Assets</label>
                {isEditing && (
                  <div className="dynamic-input-group">
                    <input
                      type="text"
                      value={newAsset}
                      onChange={(e) => setNewAsset(e.target.value)}
                      className="form-input"
                      placeholder="Add an asset"
                      onKeyPress={(e) => e.key === 'Enter' && (e.preventDefault(), addAsset())}
                    />
                    <Button type="button" onClick={addAsset} variant="secondary">
                      Add
                    </Button>
                  </div>
                )}
                <div className="dynamic-list">
                  {formData.currentAssets.length === 0 ? (
                    <p className="empty-list">No assets added yet</p>
                  ) : (
                    formData.currentAssets.map((asset, index) => (
                      <div key={index} className="dynamic-item">
                        <span className="dynamic-item-text">{asset}</span>
                        {isEditing && (
                          <button
                            type="button"
                            onClick={() => removeAsset(asset)}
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
                <label className="form-label">Recent Exits</label>
                {isEditing && (
                  <div className="dynamic-input-group">
                    <input
                      type="text"
                      value={newExit}
                      onChange={(e) => setNewExit(e.target.value)}
                      className="form-input"
                      placeholder="Add a recent exit"
                      onKeyPress={(e) => e.key === 'Enter' && (e.preventDefault(), addExit())}
                    />
                    <Button type="button" onClick={addExit} variant="secondary">
                      Add
                    </Button>
                  </div>
                )}
                <div className="dynamic-list">
                  {formData.recentExits.length === 0 ? (
                    <p className="empty-list">No exits added yet</p>
                  ) : (
                    formData.recentExits.map((exit, index) => (
                      <div key={index} className="dynamic-item">
                        <span className="dynamic-item-text">{exit}</span>
                        {isEditing && (
                          <button
                            type="button"
                            onClick={() => removeExit(exit)}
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
            </div>

            {isEditing && (
              <div className="form-actions">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={handleCancel}
                  disabled={saving}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  onClick={handleSave}
                  disabled={saving}
                >
                  {saving ? 'Saving...' : 'Save Changes'}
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
