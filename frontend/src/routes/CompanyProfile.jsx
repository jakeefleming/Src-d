import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import Header from '../components/Header';
import Button from '../components/Button';

const STAGES = ['Outreach', 'Engaged', 'Diligence', 'IOI', 'LOI'];
const CONTACT_STATUS = ['No Contact', 'Reached Out', 'In Contact'];
const STATUS_COLORS = {
  'No Contact': 'bg-gray-100 text-gray-700',
  'Reached Out': 'bg-blue-100 text-blue-800',
  'In Contact': 'bg-green-100 text-green-800',
};

function slugify(name) {
  return (name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
}

const MOCK_COMPANIES = [
  {
    id: 'acme-health',
    name: 'Acme Health',
    industry: 'Healthcare',
    size: '120 employees',
    location: 'Boston, MA',
    summary:
      'Developer of AI-driven diagnostics for hospitals. Improving clinical workflows and patient outcomes with real-time decision support.',
    stage: 'Engaged',
    contacts: [
      {
        id: 'c1',
        name: 'Jane Doe',
        title: 'Head of Partnerships',
        email: 'jane@acmehealth.com',
        status: 'In Contact',
        photo: 'https://randomuser.me/api/portraits/women/12.jpg',
        lastOutreached: '2025-10-28',
      },
      {
        id: 'c2',
        name: 'Michael Chen',
        title: 'COO',
        email: 'mchen@acmehealth.com',
        status: 'Reached Out',
        photo: 'https://randomuser.me/api/portraits/men/32.jpg',
        lastOutreached: '2025-10-25',
      },
    ],
  },
  {
    id: 'nimbus-ai',
    name: 'Nimbus AI',
    industry: 'Software',
    size: '240 employees',
    location: 'San Francisco, CA',
    summary:
      'Platform for automated ML operations and model observability. Helps teams deploy, monitor, and govern production ML at scale.',
    stage: 'Diligence',
    contacts: [
      {
        id: 'c1',
        name: 'Sarah Lee',
        title: 'VP Business Development',
        email: 'sarah@nimbus.ai',
        status: 'No Response',
        photo: 'https://randomuser.me/api/portraits/women/21.jpg',
        lastOutreached: null,
      },
      {
        id: 'c2',
        name: 'Raj Kumar',
        title: 'CEO',
        email: 'raj@nimbus.ai',
        status: 'Reached Out',
        photo: 'https://randomuser.me/api/portraits/men/45.jpg',
        lastOutreached: '2025-10-30',
      },
    ],
  },
];

function fallbackFromId(id) {
  const name = id.split('-').map((s) => s.charAt(0).toUpperCase() + s.slice(1)).join(' ');
  return {
    id,
    name,
    industry: 'Unknown',
    size: '—',
    location: '—',
    summary: 'No detailed profile found. This is a generated placeholder for quick review.',
    stage: 'Outreach',
    contacts: [],
  };
}

function CompanyProfile() {
  const params = useParams();
  const navigate = useNavigate();
  const companyId = (params.id || '').toLowerCase();
  const company = useMemo(() => {
    const byId = MOCK_COMPANIES.find((c) => c.id === companyId);
    if (byId) return byId;
    // Try by name slug if needed
    const bySlug = MOCK_COMPANIES.find((c) => slugify(c.name) === companyId);
    return bySlug || fallbackFromId(companyId);
  }, [companyId]);

  const [stage, setStage] = useState(company.stage);
  const [contacts, setContacts] = useState(company.contacts);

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

  // Log changes immediately for now
  useEffect(() => {
    // eslint-disable-next-line no-console
    console.log('Company profile updated', { id: company.id, stage, contacts });
  }, [company.id, stage, contacts]);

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
            <div className="w-full sm:w-auto">
              <label className="block text-sm font-medium text-gray-700 mb-2">Deal Status</label>
              <select
                value={stage}
                onChange={(e) => setStage(e.target.value)}
                className="w-full sm:w-64 rounded-lg border-gray-300 focus:border-blue-600 focus:ring-blue-600 text-base px-4 py-3 font-medium"
              >
                {STAGES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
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


