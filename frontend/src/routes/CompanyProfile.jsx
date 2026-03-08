import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import Header from '../components/Header';
import Button from '../components/Button';
import ReachOutModal from '../components/ReachOutModal';
import OutreachSummaryCard from '../components/OutreachSummaryCard';
import { useTargetStore } from '../stores/targetStore';
import { apiGetCompanyOutreach } from '../lib/outreach.js';
import { apiGetEbitdaPerEmployee } from '../lib/estimates.js';

const STAGES = [
  { label: 'Outreach', value: 'outreach' },
  { label: 'Engaged', value: 'engaged' },
  { label: 'Diligence', value: 'diligence' },
  { label: 'IOI', value: 'ioi' },
  // { label: 'LOI', value: 'loi' },
];
const CONTACT_STATUS = ['No Contact', 'Reached Out', 'In Contact'];
const STATUS_COLORS = {
  'No Contact': 'bg-gray-100 text-gray-700',
  'Reached Out': 'bg-emerald-100 text-emerald-800',
  'In Contact': 'bg-green-100 text-green-800',
};

function slugify(name) {
  return (name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
}

function deslugify(slug) {
  return slug.split('-').map((s) => s.charAt(0).toUpperCase() + s.slice(1)).join(' ');
}


function CompanyProfile() {
  const params = useParams();
  const navigate = useNavigate();
  const companySlug = (params.id || '').toLowerCase();
  const { targets, loading, loadTargets, updateTarget, moveToPipeline, deleteTarget } = useTargetStore();
  const [target, setTarget] = useState(null);
  const [contacts, setContacts] = useState([]);
  const [outreachData, setOutreachData] = useState(null);
  const [updating, setUpdating] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [isReachOutOpen, setIsReachOutOpen] = useState(false);
  const [activeContactId, setActiveContactId] = useState('');
  
  // EBITDA per employee: manual override (localStorage) and AI-estimated for this company's industry
  const [ebitdaPerEmployee, setEbitdaPerEmployee] = useState(() => {
    const saved = localStorage.getItem('ebitdaPerEmployee');
    return saved ? parseFloat(saved) : 200000;
  });
  const [dynamicEbitdaPerEmployee, setDynamicEbitdaPerEmployee] = useState(null); // null = loading or none, number = from API
  const [useManualOverride, setUseManualOverride] = useState(false); // when true, use ebitdaPerEmployee instead of dynamic

  // Update when localStorage changes (from Targets page)
  useEffect(() => {
    const handleStorageChange = () => {
      const saved = localStorage.getItem('ebitdaPerEmployee');
      if (saved) {
        setEbitdaPerEmployee(parseFloat(saved));
      }
    };
    window.addEventListener('storage', handleStorageChange);
    const saved = localStorage.getItem('ebitdaPerEmployee');
    if (saved) {
      setEbitdaPerEmployee(parseFloat(saved));
    }
    return () => window.removeEventListener('storage', handleStorageChange);
  }, []);

  // Fetch AI-estimated EBITDA per employee for this company's industry/description
  useEffect(() => {
    if (!target) {
      setDynamicEbitdaPerEmployee(null);
      return;
    }
    setUseManualOverride(false);
    const industry = target.industry || target.scrapedData?.industry || target.scrapedData?.sector || '';
    const description = target.description || target.scrapedData?.description || target.scrapedData?.summary || target.scrapedData?.products || '';
    setDynamicEbitdaPerEmployee(null);
    apiGetEbitdaPerEmployee(industry, description).then((val) => {
      setDynamicEbitdaPerEmployee(val);
    }).catch(() => {
      setDynamicEbitdaPerEmployee(null);
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps -- only refetch when identity/industry/description change
  }, [target?._id, target?.industry, target?.description, target?.scrapedData?.industry, target?.scrapedData?.description]);

  // Load targets and find the matching one
  useEffect(() => {
    loadTargets().catch((err) => {
      console.error('Failed to load targets:', err);
    });
  }, [loadTargets]);

  // Find target by matching slugified name and load contacts from scraped data
  useEffect(() => {
    if (targets.length > 0) {
      const found = targets.find((t) => slugify(t.name) === companySlug);
      setTarget(found || null);
      
      // Load contacts from scraped data if available
      if (found?.scrapedData?.Apollo_Contacts) {
        try {
          const contactsJson = found.scrapedData.Apollo_Contacts;
          const parsedContacts = typeof contactsJson === 'string' ? JSON.parse(contactsJson) : contactsJson;
          if (Array.isArray(parsedContacts)) {
            const formattedContacts = parsedContacts.map((contact, idx) => {
              const firstName = contact.first_name || '';
              const lastName = contact.last_name || contact.last_initial || '';
              const avatarName = `${firstName} ${lastName}`.trim() || 'Contact';
              return {
                id: `contact-${idx}`,
                firstName,
                lastName,
                name: `${firstName} ${lastName}`.trim() || 'Unknown',
                title: contact.title || '',
                email: contact.email || '',
                linkedinUrl: contact.linkedin_url || '',
                photo: contact.photo || `https://ui-avatars.com/api/?name=${encodeURIComponent(avatarName)}&background=random`,
                status: 'No Contact',
                note: '',
                lastOutreached: null,
              };
            });
            setActiveContactId(formattedContacts[0]?.id || '');
            setContacts(formattedContacts);
          } else {
            setContacts([]);
          }
        } catch (error) {
          console.error('Failed to parse contacts:', error);
          setContacts([]);
        }
      } else {
        setContacts([]);
      }
    }
  }, [targets, companySlug]);

  // Load outreach tracking data when target is available
  useEffect(() => {
    async function loadOutreachData() {
      if (!target?._id && !target?.id) {
        setOutreachData(null);
        return;
      }

      try {
        const companyId = target._id || target.id;
        const data = await apiGetCompanyOutreach(companyId);
        setOutreachData(data);
        
        // Merge outreach data with contacts to update lastOutreached
        if (data?.contacts) {
          setContacts(prevContacts => {
            if (prevContacts.length === 0) return prevContacts;
            return prevContacts.map(contact => {
              const outreachRecord = data.contacts.find(r => r.contactId === contact.id);
              if (outreachRecord?.lastOutreachAt) {
                return {
                  ...contact,
                  lastOutreached: new Date(outreachRecord.lastOutreachAt).toLocaleDateString('en-US', {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                    hour: 'numeric',
                    minute: '2-digit',
                  }),
                };
              }
              return contact;
            });
          });
        }
      } catch (err) {
        console.error('Failed to load outreach data:', err);
        setOutreachData(null);
      }
    }

    loadOutreachData();
  }, [target]);

  // Handle stage change
  const handleStageChange = async (newStage) => {
    if (!target) return;

    setUpdating(true);
    try {
      if (target.stage === null && newStage !== null) {
        // Target not in pipeline yet - move it to pipeline
        await moveToPipeline(target._id || target.id);
        // Then update to the specific stage if not outreach
        if (newStage !== 'outreach') {
          await updateTarget(target._id || target.id, { stage: newStage });
        }
      } else if (target.stage !== null) {
        // Target already in pipeline - just update stage
        await updateTarget(target._id || target.id, { stage: newStage });
      }
      // Reload targets to get updated data
      await loadTargets();
    } catch (err) {
      console.error('Failed to update target stage:', err);
      alert('Failed to update deal status. Please try again.');
    } finally {
      setUpdating(false);
    }
  };

  const handleDeleteTarget = async () => {
    if (!target) return;
    const confirmed = confirm(`Delete ${target.name}? This removes the company from Top Targets and the pipeline.`);
    if (!confirmed) return;

    setDeleting(true);
    try {
      await deleteTarget(target._id || target.id);
      await loadTargets();
      navigate('/targets');
    } catch (err) {
      console.error('Failed to delete target:', err);
      alert('Failed to delete target. Please try again.');
    } finally {
      setDeleting(false);
    }
  };

  function cycleStatus(current) {
    const index = CONTACT_STATUS.indexOf(current);
    const nextIndex = index === -1 ? 0 : (index + 1) % CONTACT_STATUS.length;
    return CONTACT_STATUS[nextIndex];
  }

  function updateContactStatus(id) {
    setContacts((prev) =>
      prev.map((c) =>
        c.id === id ? { ...c, status: cycleStatus(c.status) } : c,
      ),
    );
  }

  // Show loading or not found state
  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <Header />
        <main className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="text-center py-12">
            <p className="text-gray-500">Loading company profile...</p>
          </div>
        </main>
      </div>
    );
  }

  if (!target) {
    const companyName = deslugify(companySlug);
    return (
      <div className="min-h-screen bg-gray-50">
        <Header />
        <main className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="bg-white rounded-xl shadow p-6 text-center">
            <h1 className="text-2xl font-bold text-gray-900 mb-2">{companyName}</h1>
            <p className="text-gray-600 mb-4">Company not found in your targets.</p>
            <p className="text-sm text-gray-500 mb-6">
              This company may not have been identified yet, or the URL may be incorrect.
            </p>
            <Button variant="secondary" onClick={() => navigate('/targets')}>
              Go to Top Targets
            </Button>
          </div>
        </main>
      </div>
    );
  }

  function openReachOut(contactId) {
    const id = contactId || contacts[0]?.id || '';
    setActiveContactId(id);
    setIsReachOutOpen(true);
  }

  function closeReachOut() {
    setIsReachOutOpen(false);
  }

  // Extract data from target and scrapedData, with scrapedData taking precedence
  const scraped = target.scrapedData || {};
  const keyHighlights = Array.isArray(scraped.key_highlights)
    ? scraped.key_highlights
    : Array.isArray(scraped.highlights)
      ? scraped.highlights
      : [];
  // Extract headcount as a number for EBITDA calculation; use max(estimated employees, contacts found)
  const headcountValue = target.headcount || scraped.headcount || scraped.employees || scraped.estimated_num_employees || null;
  const headcountNum = typeof headcountValue === 'number' ? headcountValue : 
                       (typeof headcountValue === 'string' && headcountValue.trim() ? 
                        parseInt(headcountValue.replace(/[^0-9]/g, ''), 10) : null);
  const contactsCount = (() => {
    const raw = scraped.Apollo_Contacts;
    if (!raw) return 0;
    try {
      const arr = typeof raw === 'string' ? JSON.parse(raw) : raw;
      return Array.isArray(arr) ? arr.length : 0;
    } catch { return 0; }
  })();
  const effectiveHeadcount = Math.max(headcountNum || 0, contactsCount);
  
  // Use manual override if user set it, else AI-estimated when available, else localStorage default
  const effectiveEbitdaPerEmployee = useManualOverride ? ebitdaPerEmployee : (dynamicEbitdaPerEmployee ?? ebitdaPerEmployee);
  const ebitdaEstimate = effectiveHeadcount > 0 ? effectiveHeadcount * effectiveEbitdaPerEmployee : null;

  const company = {
    name: target.name,
    industry: target.industry || scraped.industry || scraped.sector || 'Uncategorized',
    location: target.location || scraped.location || scraped.city || '—',
    summary: target.description || scraped.description || scraped.summary || scraped.products || 'No description available.',
    website: target.website || scraped.website || scraped.url || '',
    revenue: target.revenue || scraped.revenue || scraped.revenue_range || '',
    headcount: headcountValue,
    headcountNum: effectiveHeadcount,
    ebitdaEstimate: ebitdaEstimate,
    effectiveEbitdaPerEmployee,
    useDynamicEbitda: !useManualOverride && dynamicEbitdaPerEmployee != null,
    keyHighlights,
    scrapedData: target.scrapedData || null,
  };
  const activeContact = contacts.find((c) => c.id === activeContactId) || contacts[0] || null;

  return (
    <div className="min-h-screen bg-gray-50">
      <Header />
      <main className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="bg-white rounded-xl shadow p-6 mb-6 relative">
          <button
            onClick={handleDeleteTarget}
            disabled={deleting}
            className="absolute top-4 right-4 p-2 text-gray-400 hover:text-red-500 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            aria-label="Delete target"
            title="Delete target"
          >
            {deleting ? (
              <svg className="w-5 h-5 animate-spin" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
              </svg>
            ) : (
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
              </svg>
            )}
          </button>
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 pr-12">
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">{company.name}</h1>
              <div className="flex flex-wrap items-center gap-2 mt-1">
                {company.industry && company.industry !== 'Uncategorized' && (
                  <span className="px-3 py-1 bg-emerald-100 text-emerald-800 rounded-full text-sm font-medium">
                    {company.industry}
                  </span>
                )}
                {company.location && company.location !== '—' && (
                  <span className="px-3 py-1 bg-gray-100 text-gray-700 rounded-full text-sm font-medium">
                    📍 {company.location}
                  </span>
                )}
              </div>
              <p className="mt-3 text-gray-700">{company.summary}</p>
            </div>
            <div className="w-full sm:w-auto flex flex-col gap-3">
              {target.stage !== null && target.stage !== undefined ? (
                <>
                <label className="block text-sm font-medium text-gray-700 mb-2">Deal Status</label>
                <select
                  value={target.stage}
                  onChange={(e) => handleStageChange(e.target.value)}
                  disabled={updating}
                  className="w-full sm:w-64 rounded-lg border-gray-300 focus:border-emerald-600 focus:ring-emerald-600 text-base px-4 py-3 font-medium disabled:opacity-50"
                >
                  {STAGES.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </select>
                {updating && (
                  <p className="text-xs text-gray-500 mt-1">Updating...</p>
                )}
                </>
              ) : (
                <>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Deal Status</label>
                  <div className="w-full sm:w-64 rounded-lg border-gray-300 bg-gray-50 text-base px-4 py-3 font-medium text-gray-500 mb-2">
                    Not in Pipeline
                  </div>
                  <Button
                    variant="secondary"
                    onClick={async () => {
                      setUpdating(true);
                      try {
                        await moveToPipeline(target._id || target.id);
                        await loadTargets();
                      } catch (err) {
                        console.error('Failed to move to pipeline:', err);
                        alert('Failed to move target to pipeline. Please try again.');
                      } finally {
                        setUpdating(false);
                      }
                    }}
                    disabled={updating}
                    className="w-full sm:w-64"
                  >
                    {updating ? 'Moving...' : 'Move to Pipeline'}
                  </Button>
                </>
              )}
            </div>
          </div>
        </div>

        {/* EBITDA Per Employee: AI-estimated for industry + optional override */}
        {company.headcountNum && company.headcountNum > 0 && (
          <div className="bg-white rounded-xl shadow p-4 sm:p-6 mb-6">
            <div className="flex flex-wrap items-center gap-4">
              <label className="text-sm font-medium text-gray-700 whitespace-nowrap">
                EBITDA per Employee:
              </label>
              {company.useDynamicEbitda ? (
                <span className="text-sm text-gray-700">
                  <span className="font-medium">${(company.effectiveEbitdaPerEmployee / 1000).toFixed(0)}K</span>
                  <span className="text-gray-500 ml-1">(AI-estimated for this industry)</span>
                </span>
              ) : (
                <span className="text-sm text-gray-500">Loading estimate…</span>
              )}
              <span className="text-gray-400">|</span>
              <label className="text-sm text-gray-600">Override:</label>
              <div className="flex items-center gap-2">
                <span className="text-gray-600">$</span>
                <input
                  type="text"
                  value={ebitdaPerEmployee.toLocaleString()}
                  onChange={(e) => {
                    setUseManualOverride(true);
                    const cleaned = e.target.value.replace(/,/g, '');
                    const val = parseFloat(cleaned);
                    if (!isNaN(val) && val >= 0) {
                      setEbitdaPerEmployee(val);
                      localStorage.setItem('ebitdaPerEmployee', val.toString());
                    } else if (cleaned === '' || cleaned === '-') {
                      setEbitdaPerEmployee(0);
                      localStorage.setItem('ebitdaPerEmployee', '0');
                    }
                  }}
                  onBlur={(e) => {
                    const cleaned = e.target.value.replace(/,/g, '');
                    const val = parseFloat(cleaned);
                    if (isNaN(val) || val < 0) {
                      setEbitdaPerEmployee(200000);
                      localStorage.setItem('ebitdaPerEmployee', '200000');
                    }
                  }}
                  className="w-40 rounded-lg border-gray-300 focus:border-emerald-500 focus:ring-emerald-500 px-3 py-1.5 text-sm"
                  placeholder="200,000"
                />
                <button
                  onClick={() => {
                    setEbitdaPerEmployee(200000);
                    localStorage.setItem('ebitdaPerEmployee', '200000');
                  }}
                  className="text-xs text-emerald-600 hover:text-emerald-800 underline"
                >
                  Reset to $200K
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Company Details Section */}
        <div className="bg-white rounded-xl shadow p-6 mb-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Company Details</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="text-sm font-medium text-gray-600">Industry</label>
              <p className="mt-1 text-gray-900">{company.industry && company.industry !== 'Uncategorized' ? company.industry : 'Not specified'}</p>
            </div>
            <div>
              <label className="text-sm font-medium text-gray-600">Location</label>
              <p className="mt-1 text-gray-900">{company.location && company.location !== '—' ? company.location : 'Not specified'}</p>
            </div>
            {company.website && (
              <div>
                <label className="text-sm font-medium text-gray-600">Website</label>
                <p className="mt-1">
                  <a 
                    href={company.website.startsWith('http') ? company.website : `https://${company.website}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-emerald-600 hover:underline"
                  >
                    {company.website}
                  </a>
                </p>
              </div>
            )}
            {company.revenue && (
              <div>
                <label className="text-sm font-medium text-gray-600">Revenue</label>
                <p className="mt-1 text-gray-900">{company.revenue}</p>
              </div>
            )}
            {company.headcountNum && company.headcountNum > 0 && (
              <div>
                <label className="text-sm font-medium text-gray-600">Estimated Employees</label>
                <p className="mt-1 text-gray-900">{company.headcountNum.toLocaleString()}</p>
              </div>
            )}
            {company.ebitdaEstimate && (
              <div>
                <label className="text-sm font-medium text-gray-600">Estimated EBITDA</label>
                <p className="mt-1 text-gray-900 font-semibold">
                  ${(company.ebitdaEstimate / 1000000).toFixed(1)}M
                  <span className="text-xs font-normal text-gray-500 ml-2">
                    ({company.headcountNum.toLocaleString()} × ${(company.effectiveEbitdaPerEmployee / 1000).toFixed(0)}K
                    {company.useDynamicEbitda ? ' AI-est.' : ''})
                  </span>
                </p>
              </div>
            )}
            {company.scrapedData && (
              <>
                {company.scrapedData.parent_company && (
                  <div>
                    <label className="text-sm font-medium text-gray-600">Parent Company</label>
                    <p className="mt-1 text-gray-900">{company.scrapedData.parent_company}</p>
                  </div>
                )}
                {company.scrapedData.management && (
                  <div className="md:col-span-2">
                    <label className="text-sm font-medium text-gray-600">Management</label>
                    <p className="mt-1 text-gray-900">{company.scrapedData.management}</p>
                  </div>
                )}
                {company.scrapedData.founded && (
                  <div>
                    <label className="text-sm font-medium text-gray-600">Founded</label>
                    <p className="mt-1 text-gray-900">{company.scrapedData.founded}</p>
                  </div>
                )}
                {company.scrapedData.funding && (
                  <div>
                    <label className="text-sm font-medium text-gray-600">Funding</label>
                    <p className="mt-1 text-gray-900">{company.scrapedData.funding}</p>
                  </div>
                )}
                {company.scrapedData.technologies && (
                  <div className="md:col-span-2">
                    <label className="text-sm font-medium text-gray-600">Technologies</label>
                    <p className="mt-1 text-gray-900">{company.scrapedData.technologies}</p>
                  </div>
                )}
                {company.scrapedData.key_people && (
                  <div className="md:col-span-2">
                    <label className="text-sm font-medium text-gray-600">Key People</label>
                    <p className="mt-1 text-gray-900">{company.scrapedData.key_people}</p>
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        {/* Outreach Summary Card */}
        {contacts.length > 0 && (
          <div className="mt-6">
            <OutreachSummaryCard contacts={contacts} outreachData={outreachData} />
          </div>
        )}

        <div className="bg-white rounded-xl shadow p-6 mt-6">
          <div className="flex items-center justify-between gap-3 mb-4">
            <h2 className="text-lg font-semibold text-gray-900">Outreach</h2>
          </div>
          {contacts.length === 0 ? (
            <p className="text-gray-500">No contacts yet.</p>
          ) : (
            <ul className="space-y-4">
              {contacts.map((c) => (
                <li key={c.id} className="bg-gray-50 rounded-lg p-4 flex flex-col gap-4">
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex items-center gap-4">
                      <img
                        src={c.photo}
                        alt={c.name}
                        className="h-12 w-12 rounded-full object-cover shadow"
                      />
                      <div>
                        <div className="font-medium text-gray-900">{c.name}</div>
                        <div className="text-sm text-gray-600">{c.title}</div>
                        <div className="text-sm text-emerald-600 hover:underline cursor-pointer">
                          {c.email}
                        </div>
                        {c.linkedinUrl && (
                          <div className="text-sm text-gray-500">
                            LinkedIn:{' '}
                            <a
                              href={c.linkedinUrl}
                              target="_blank"
                              rel="noreferrer noopener"
                              className="text-emerald-600 hover:underline cursor-pointer"
                            >
                              View profile
                            </a>
                          </div>
                        )}
                        <div className="text-xs text-gray-500 mt-1">
                          Last outreached: {c.lastOutreached || 'Never'}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => updateContactStatus(c.id)}
                        className={`px-3 py-1 rounded-full text-xs font-semibold transition ${STATUS_COLORS[c.lastOutreached ? 'Reached Out' : c.status] || STATUS_COLORS['No Contact']}`}
                      >
                        {c.lastOutreached ? 'Reached Out' : c.status}
                      </button>
                      <Button
                        variant="secondary"
                        className="!px-3 !py-1 !text-xs"
                        onClick={() => openReachOut(c.id)}
                      >
                        {c.lastOutreached ? 'Follow Up' : 'Reach Out'}
                      </Button>
                    </div>
                  </div>
                  <div className="flex flex-col gap-2">
                    <label className="text-xs font-medium text-gray-600" htmlFor={`note-${c.id}`}>Notes</label>
                    <textarea
                      id={`note-${c.id}`}
                      value={c.note || ''}
                      onChange={(e) =>
                        setContacts((prev) =>
                          prev.map((contact) =>
                            contact.id === c.id ? { ...contact, note: e.target.value } : contact,
                          ),
                        )
                      }
                      className="w-full rounded-lg border border-gray-200 focus:border-emerald-500 focus:ring-emerald-500 text-sm px-3 py-2 bg-white"
                      rows={2}
                      placeholder="Add notes about recent conversations, follow-ups, or next steps."
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="flex items-center justify-end mt-6">
          <Button variant="secondary" onClick={() => navigate(-1)}>
            Close
          </Button>
        </div>
      </main>
      <ReachOutModal
        open={isReachOutOpen}
        onClose={closeReachOut}
        company={company}
        contacts={contacts}
        defaultContactId={activeContact?.id || ''}
        whyInterested={activeContact?.note || ''}
        companyId={target?._id || target?.id || null}
        onOutreachSent={async () => {
          // Reload outreach data after marking as sent
          if (target?._id || target?.id) {
            try {
              const companyId = target._id || target.id;
              const data = await apiGetCompanyOutreach(companyId);
              setOutreachData(data);
              
              // Update contacts with new outreach data
              if (data?.contacts && contacts.length > 0) {
                setContacts(prevContacts => prevContacts.map(contact => {
                  const outreachRecord = data.contacts.find(r => r.contactId === contact.id);
                  if (outreachRecord?.lastOutreachAt) {
                    return {
                      ...contact,
                      lastOutreached: new Date(outreachRecord.lastOutreachAt).toLocaleDateString('en-US', {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                        hour: 'numeric',
                        minute: '2-digit',
                      }),
                    };
                  }
                  return contact;
                }));
              }
            } catch (err) {
              console.error('Failed to reload outreach data:', err);
            }
          }
        }}
      />
    </div>
  );
}

export default CompanyProfile;


