import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import Header from '../components/Header';
import Button from '../components/Button';
import { useUserStore } from '../stores/userStore';
import { apiListUploads } from '../lib/uploads.js';
import './UploadResults.css';

function UploadResults() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { ensureUser } = useUserStore();
  const [upload, setUpload] = useState(null);
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(true);
  
  // EBITDA per employee setting (default $200,000) - sync with Targets page
  const [ebitdaPerEmployee, setEbitdaPerEmployee] = useState(() => {
    const saved = localStorage.getItem('ebitdaPerEmployee');
    return saved ? parseFloat(saved) : 200000;
  });
  
  // Update when localStorage changes
  useEffect(() => {
    const handleStorageChange = () => {
      const saved = localStorage.getItem('ebitdaPerEmployee');
      if (saved) {
        setEbitdaPerEmployee(parseFloat(saved));
      }
    };
    window.addEventListener('storage', handleStorageChange);
    // Also check on mount/update
    const saved = localStorage.getItem('ebitdaPerEmployee');
    if (saved) {
      setEbitdaPerEmployee(parseFloat(saved));
    }
    return () => window.removeEventListener('storage', handleStorageChange);
  }, []);

  const loadUpload = useCallback(async () => {
    try {
      const ensured = await ensureUser();
      const uploads = await apiListUploads(ensured._id);
      const found = uploads.find(u => (u._id || u.id) === id);
      
      if (found) {
        setUpload(found);
        if (found.processingResults && Array.isArray(found.processingResults)) {
          setResults(found.processingResults);
        } else if (found.processingResults) {
          // Handle case where it might be stored differently
          setResults(Array.isArray(found.processingResults) ? found.processingResults : []);
        }
      }
    } catch (error) {
      console.error('Failed to load upload:', error);
    } finally {
      setLoading(false);
    }
  }, [ensureUser, id]);

  useEffect(() => {
    loadUpload();
  }, [loadUpload]);

  const parseApolloContacts = (contactsJson) => {
    if (!contactsJson) return [];
    try {
      return JSON.parse(contactsJson);
    } catch {
      return [];
    }
  };

  if (loading) {
    return (
      <div className="upload-results-page">
        <Header />
        <main className="upload-results-main">
          <div className="loading-container">
            <div className="loading-spinner"></div>
            <p>Loading results...</p>
          </div>
        </main>
      </div>
    );
  }

  if (!upload) {
    return (
      <div className="upload-results-page">
        <Header />
        <main className="upload-results-main">
          <div className="error-container">
            <p>Upload not found</p>
            <Button onClick={() => navigate('/uploads')}>Back to Uploads</Button>
          </div>
        </main>
      </div>
    );
  }

  if (!results || results.length === 0) {
    return (
      <div className="upload-results-page">
        <Header />
        <main className="upload-results-main">
          <div className="upload-results-container">
            <div className="upload-results-header">
              <div>
                <h1 className="upload-results-title">Processing Results</h1>
                <p className="upload-results-subtitle">{upload.name}</p>
              </div>
              <Button variant="secondary" onClick={() => navigate('/uploads')}>
                Back to Uploads
              </Button>
            </div>
            <div className="no-results">
              <p>No processing results available yet.</p>
              <p className="no-results-note">Results will appear here once processing is complete.</p>
            </div>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="upload-results-page">
      <Header />
      <main className="upload-results-main">
        <div className="upload-results-container">
          <div className="upload-results-header">
            <div>
              <h1 className="upload-results-title">Processing Results</h1>
              <p className="upload-results-subtitle">
                {upload.name} • {results.length} {results.length === 1 ? 'company' : 'companies'}
              </p>
            </div>
            <Button variant="secondary" onClick={() => navigate('/uploads')}>
              Back to Uploads
            </Button>
          </div>

          {/* EBITDA Per Employee Setting */}
          {results.some(r => {
            const headcount = r.headcount || r.employees || r.estimated_num_employees;
            return headcount && (typeof headcount === 'number' ? headcount > 0 : parseInt(String(headcount).replace(/[^0-9]/g, ''), 10) > 0);
          }) && (
            <div className="mb-6 bg-white rounded-xl shadow p-4 sm:p-6">
              <div className="flex items-center gap-4">
                <label className="text-sm font-medium text-gray-700 whitespace-nowrap">
                  Estimated EBITDA per Employee:
                </label>
                <div className="flex items-center gap-2">
                  <span className="text-gray-600">$</span>
                  <input
                    type="text"
                    value={ebitdaPerEmployee.toLocaleString()}
                    onChange={(e) => {
                      // Remove commas and parse the number
                      const cleaned = e.target.value.replace(/,/g, '');
                      const val = parseFloat(cleaned);
                      if (!isNaN(val) && val >= 0) {
                        setEbitdaPerEmployee(val);
                        localStorage.setItem('ebitdaPerEmployee', val.toString());
                      } else if (cleaned === '' || cleaned === '-') {
                        // Allow empty or just minus sign while typing
                        setEbitdaPerEmployee(0);
                        localStorage.setItem('ebitdaPerEmployee', '0');
                      }
                    }}
                    onBlur={(e) => {
                      // Ensure we have a valid number on blur
                      const cleaned = e.target.value.replace(/,/g, '');
                      const val = parseFloat(cleaned);
                      if (isNaN(val) || val < 0) {
                        setEbitdaPerEmployee(200000);
                        localStorage.setItem('ebitdaPerEmployee', '200000');
                      }
                    }}
                    className="w-40 rounded-lg border-gray-300 focus:border-blue-500 focus:ring-blue-500 px-3 py-1.5 text-sm"
                    placeholder="200,000"
                  />
                  <button
                    onClick={() => {
                      setEbitdaPerEmployee(200000);
                      localStorage.setItem('ebitdaPerEmployee', '200000');
                    }}
                    className="text-xs text-blue-600 hover:text-blue-800 underline"
                  >
                    Reset to $200K
                  </button>
                </div>
              </div>
            </div>
          )}

          <div className="results-grid">
            {results.map((result, index) => {
              const apolloContacts = parseApolloContacts(result.Apollo_Contacts);
              // Get company name from various possible fields
              const companyName = result.company || result.name || result.company_name || 'Unknown Company';
              // Create slug for routing
              const companySlug = companyName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
              
              return (
                <div key={index} className="result-card">
                  <div className="result-card-header">
                    <h2 className="result-company-name">
                      <button
                        onClick={() => navigate(`/company/${companySlug}`)}
                        className="text-blue-600 hover:text-blue-800 hover:underline font-semibold"
                      >
                        {companyName}
                      </button>
                    </h2>
                    {result.url && (
                      <a 
                        href={result.url} 
                        target="_blank" 
                        rel="noopener noreferrer"
                        className="result-url"
                      >
                        {result.url}
                      </a>
                    )}
                    <div className="flex flex-wrap items-center gap-2 mt-2">
                      {typeof result.score === 'number' && (
                        <span className={`inline-block text-xs font-semibold px-2 py-1 rounded-full ${
                          result.score >= 90 ? 'bg-green-100 text-green-800' :
                          result.score >= 70 ? 'bg-amber-100 text-amber-800' :
                          'bg-gray-100 text-gray-800'
                        }`}>
                          Fit: {Math.round(result.score)}%
                        </span>
                      )}
                      {result.industry && (
                        <span className="px-3 py-1 bg-blue-100 text-blue-800 rounded-full text-sm font-medium">
                          {result.industry}
                        </span>
                      )}
                      {result.location && (
                        <span className="px-3 py-1 bg-gray-100 text-gray-700 rounded-full text-sm font-medium">
                          📍 {result.location}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="result-content">
                    <div className="result-section">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
                        <div>
                          <label className="text-sm font-medium text-gray-600">Industry</label>
                          <p className="mt-1 text-gray-900">{result.industry || 'Not specified'}</p>
                        </div>
                        <div>
                          <label className="text-sm font-medium text-gray-600">Location</label>
                          <p className="mt-1 text-gray-900">{result.location || 'Not specified'}</p>
                        </div>
                        {(() => {
                          const headcount = result.headcount || result.employees || result.estimated_num_employees;
                          const headcountNum = typeof headcount === 'number' ? headcount : 
                                             (typeof headcount === 'string' && headcount.trim() ? 
                                              parseInt(headcount.replace(/[^0-9]/g, ''), 10) : null);
                          if (headcountNum && headcountNum > 0) {
                            const ebitda = headcountNum * ebitdaPerEmployee;
                            return (
                              <>
                                <div>
                                  <label className="text-sm font-medium text-gray-600">Estimated Employees</label>
                                  <p className="mt-1 text-gray-900">{headcountNum.toLocaleString()}</p>
                                </div>
                                <div>
                                  <label className="text-sm font-medium text-gray-600">Estimated EBITDA</label>
                                  <p className="mt-1 text-gray-900 font-semibold">
                                    ${(ebitda / 1000000).toFixed(1)}M
                                    <span className="text-xs font-normal text-gray-500 ml-2">
                                      ({headcountNum.toLocaleString()} × ${(ebitdaPerEmployee / 1000).toFixed(0)}K)
                                    </span>
                                  </p>
                                </div>
                              </>
                            );
                          }
                          return null;
                        })()}
                      </div>
                    </div>
                    {result.products && (
                      <div className="result-section">
                        <h3 className="result-section-title">Products & Services</h3>
                        <p className="result-section-content">{result.products}</p>
                      </div>
                    )}

                    {result.parent_company && (
                      <div className="result-section">
                        <h3 className="result-section-title">Parent Company</h3>
                        <p className="result-section-content">{result.parent_company}</p>
                      </div>
                    )}

                    {result.management && (
                      <div className="result-section">
                        <h3 className="result-section-title">Management</h3>
                        <p className="result-section-content">{result.management}</p>
                      </div>
                    )}

                    {apolloContacts.length > 0 && (
                      <div className="result-section">
                        <h3 className="result-section-title">Contacts ({apolloContacts.length})</h3>
                        <div className="contacts-list">
                          {apolloContacts.map((contact, idx) => (
                            <div key={idx} className="contact-item">
                              <div className="flex flex-col gap-1">
                                <span className="contact-name">
                                  {contact.first_name} {contact.last_name || (contact.last_initial ? `${contact.last_initial}.` : '')}
                                </span>
                                {contact.title && (
                                  <span className="contact-title">{contact.title}</span>
                                )}
                                {contact.email && (
                                  <a href={`mailto:${contact.email}`} className="text-sm text-gray-600 hover:underline">
                                    {contact.email}
                                  </a>
                                )}
                                {contact.linkedin_url && (
                                  <a href={contact.linkedin_url} target="_blank" rel="noopener noreferrer" className="text-sm text-blue-600 hover:underline">
                                    LinkedIn
                                  </a>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {result.pages_crawled && (
                      <div className="result-section">
                        <h3 className="result-section-title">Pages Crawled</h3>
                        <p className="result-section-content small">
                          {result.pages_crawled.split(',').slice(0, 3).join(', ')}
                          {result.pages_crawled.split(',').length > 3 && '...'}
                        </p>
                      </div>
                    )}

                    {result.sources && (
                      <div className="result-meta">
                        <span className="result-sources">Sources: {result.sources}</span>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </main>
    </div>
  );
}

export default UploadResults;

