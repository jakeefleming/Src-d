import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import Header from '../components/Header';
import Button from '../components/Button';
import { useTargetStore } from '../stores/targetStore';

const STAGES = [
  { label: 'Outreach', value: 'outreach' },
  { label: 'Engaged', value: 'engaged' },
  { label: 'Diligence', value: 'diligence' },
  { label: 'IOI', value: 'ioi' },
  { label: 'LOI', value: 'loi' },
];
const CONTACT_STATUS = ['No Contact', 'Reached Out', 'In Contact'];
const STATUS_COLORS = {
  'No Contact': 'bg-gray-100 text-gray-700',
  'Reached Out': 'bg-blue-100 text-blue-800',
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
  const { targets, loading, loadTargets, updateTarget, moveToPipeline } = useTargetStore();
  const [target, setTarget] = useState(null);
  const [contacts, setContacts] = useState([]);
  const [updating, setUpdating] = useState(false);

  // Load targets and find the matching one
  useEffect(() => {
    loadTargets().catch((err) => {
      console.error('Failed to load targets:', err);
    });
  }, [loadTargets]);

  // Find target by matching slugified name
  useEffect(() => {
    if (targets.length > 0) {
      const found = targets.find((t) => slugify(t.name) === companySlug);
      setTarget(found || null);
      setContacts([]); // Reset contacts for now
    }
  }, [targets, companySlug]);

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

  const company = {
    name: target.name,
    industry: target.industry || 'Uncategorized',
    size: target.headcount ? `${target.headcount} employees` : '—',
    location: target.location || '—',
    summary: target.description || 'No description available.',
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <Header />
      <main className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="bg-white rounded-xl shadow p-6 mb-6">
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">{company.name}</h1>
              <p className="text-gray-600 mt-1">
                {company.industry} • {company.size} • {company.location}
              </p>
              <p className="mt-3 text-gray-700">{company.summary}</p>
            </div>
            {target.stage !== null && target.stage !== undefined ? (
              <div className="w-full sm:w-auto">
                <label className="block text-sm font-medium text-gray-700 mb-2">Deal Status</label>
                <select
                  value={target.stage}
                  onChange={(e) => handleStageChange(e.target.value)}
                  disabled={updating}
                  className="w-full sm:w-64 rounded-lg border-gray-300 focus:border-blue-600 focus:ring-blue-600 text-base px-4 py-3 font-medium disabled:opacity-50"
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
              </div>
            ) : (
              <div className="w-full sm:w-auto">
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
              </div>
            )}
          </div>
        </div>

        <div className="bg-white rounded-xl shadow p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Outreach</h2>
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
                        <div className="text-sm text-gray-500">{c.email}</div>
                        <div className="text-xs text-gray-500 mt-1">
                          Last outreached: {c.lastOutreached || 'Never'}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => updateContactStatus(c.id)}
                        className={`px-3 py-1 rounded-full text-xs font-semibold transition ${STATUS_COLORS[c.status] || STATUS_COLORS['No Contact']}`}
                      >
                        {c.status}
                      </button>
                      <Button
                        variant="secondary"
                        className="!px-3 !py-1 !text-xs"
                      >
                        {c.status === 'No Contact' ? 'Reach Out' : 'Follow Up'}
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
                      className="w-full rounded-lg border border-gray-200 focus:border-blue-500 focus:ring-blue-500 text-sm px-3 py-2 bg-white"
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
    </div>
  );
}

export default CompanyProfile;


