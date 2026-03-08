import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import Header from '../components/Header';
import Button from '../components/Button';
import { useUserStore } from '../stores/userStore';
import { apiListUploads } from '../lib/uploads.js';
import { apiGetEbitdaPerEmployee } from '../lib/estimates.js';
import './UploadResults.css';

function ebitdaCacheKey(industry, description) {
  const ind = (industry || '').trim().toLowerCase().slice(0, 100);
  const desc = (description || '').trim().slice(0, 300);
  return `${ind}|${desc}`;
}

function UploadResults() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { ensureUser } = useUserStore();
  const [upload, setUpload] = useState(null);
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(true);
  
  // EBITDA per employee: default + AI-estimated per industry (map of cacheKey -> value)
  const [ebitdaPerEmployee, setEbitdaPerEmployee] = useState(() => {
    const saved = localStorage.getItem('ebitdaPerEmployee');
    return saved ? parseFloat(saved) : 200000;
  });
  const [ebitdaMap, setEbitdaMap] = useState({});

  useEffect(() => {
    const handleStorageChange = () => {
      const saved = localStorage.getItem('ebitdaPerEmployee');
      if (saved) setEbitdaPerEmployee(parseFloat(saved));
    };
    window.addEventListener('storage', handleStorageChange);
    const saved = localStorage.getItem('ebitdaPerEmployee');
    if (saved) setEbitdaPerEmployee(parseFloat(saved));
    return () => window.removeEventListener('storage', handleStorageChange);
  }, []);

  // Fetch AI-estimated EBITDA per employee for each result's industry/description
  useEffect(() => {
    if (!results.length) return;
    results.forEach((r) => {
      const industry = r.industry || r.sector || '';
      const description = r.description || r.summary || r.products || '';
      const key = ebitdaCacheKey(industry, description);
      apiGetEbitdaPerEmployee(industry, description).then((val) => {
        setEbitdaMap((prev) => (prev[key] === val ? prev : { ...prev, [key]: val }));
      });
    });
  }, [results]);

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
                <h1 className="upload-results-title">Uploaded Results</h1>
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
              <h1 className="upload-results-title">Uploaded Results</h1>
              <p className="upload-results-subtitle">
                {upload.name} • {results.length} {results.length === 1 ? 'company' : 'companies'}
              </p>
            </div>
            <Button variant="secondary" onClick={() => navigate('/uploads')}>
              Back to Uploads
            </Button>
          </div>

          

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
                        className="text-emerald-600 hover:text-emerald-800 hover:underline font-semibold"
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
                        <span className="px-3 py-1 bg-emerald-100 text-emerald-800 rounded-full text-sm font-medium">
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
                          const rawContacts = result.Apollo_Contacts;
                          const apolloContacts = Array.isArray(rawContacts) ? rawContacts : parseApolloContacts(rawContacts);
                          const contactsCount = Array.isArray(apolloContacts) ? apolloContacts.length : 0;
                          const effectiveHeadcount = Math.max(headcountNum || 0, contactsCount);
                          if (effectiveHeadcount > 0) {
                            const key = ebitdaCacheKey(result.industry || result.sector, result.description || result.summary || result.products);
                            const perEmp = ebitdaMap[key] ?? ebitdaPerEmployee;
                            const ebitda = effectiveHeadcount * perEmp;
                            return (
                              <>
                                <div>
                                  <label className="text-sm font-medium text-gray-600">Estimated Employees</label>
                                  <p className="mt-1 text-gray-900">{effectiveHeadcount.toLocaleString()}</p>
                                </div>
                                <div>
                                  <label className="text-sm font-medium text-gray-600">Estimated EBITDA</label>
                                  <p className="mt-1 text-gray-900 font-semibold">
                                    ${(ebitda / 1000000).toFixed(1)}M
                                    <span className="text-xs font-normal text-gray-500 ml-2">
                                      ({effectiveHeadcount.toLocaleString()} × ${(perEmp / 1000).toFixed(0)}K
                                      {ebitdaMap[key] != null ? ' AI-est.' : ''})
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
                                  <a href={contact.linkedin_url} target="_blank" rel="noopener noreferrer" className="text-sm text-emerald-600 hover:underline">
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

