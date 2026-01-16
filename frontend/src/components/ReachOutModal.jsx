import { useEffect, useMemo, useState } from 'react';
import Button from './Button';
import { apiGenerateOutreach } from '../lib/outreach.js';
import { useUserStore } from '../stores/userStore.js';

function formatRange(min, max) {
  if (!min && !max) return '';
  if (min && max) return `${min} to ${max}`;
  return min ? `From ${min}` : `Up to ${max}`;
}

export default function ReachOutModal({
  open,
  onClose,
  company,
  contacts = [],
  defaultContactId = '',
  whyInterested = '',
}) {
  const { ensureUser } = useUserStore();
  const [selectedContactId, setSelectedContactId] = useState(defaultContactId);
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [lastCopied, setLastCopied] = useState('');

  const selectedContact = useMemo(() => {
    const match = contacts.find((c) => c.id === selectedContactId);
    return match || contacts[0] || null;
  }, [contacts, selectedContactId]);

  useEffect(() => {
    if (open) {
      setSelectedContactId(defaultContactId || contacts[0]?.id || '');
      setError('');
      setLastCopied('');
      setSubject('');
      setBody('');
      if (contacts.length > 0) {
        handleGenerate(defaultContactId || contacts[0]?.id);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  async function handleGenerate(contactId = selectedContactId) {
    if (!open) return;
    setLoading(true);
    setError('');
    setLastCopied('');
    try {
      const user = await ensureUser();
      const contact = contacts.find((c) => c.id === contactId) || selectedContact || {};

      const payload = {
        userProfile: {
          firmName: user?.companyName,
          firmDescription: user?.companyDescription || '',
          investmentFocus: Array.isArray(user?.industries) ? user.industries.join(', ') : '',
          checkSizeRange: formatRange(user?.dealSizeMin, user?.dealSizeMax),
          geography: user?.location || '',
          thesisKeywords: user?.industries || [],
          website: user?.companyWebsite || '',
          senderName: user?.contactName || user?.companyName || '',
          senderTitle: user?.stageOfFocus || 'Investor',
          senderEmail: user?.contactEmail || user?.email || '',
          tonePreference: user?.tonePreference || '',
          fundName: user?.fundName || '',
        },
        company: {
          companyName: company?.name || company?.companyName,
          industry: company?.industry,
          location: company?.location,
          size: company?.headcount || company?.revenue || company?.size,
          summary: company?.summary,
          keyHighlights: company?.keyHighlights || [],
          website: company?.website,
        },
        contact: {
          contactFirstName: contact.firstName || (contact.name || '').split(' ')[0] || '',
          contactLastName: contact.lastName || (contact.name || '').split(' ').slice(1).join(' '),
          contactTitle: contact.title || '',
          contactEmail: contact.email || '',
          linkedinUrl: contact.linkedinUrl || '',
        },
        whyInterested: contact.note || whyInterested || '',
      };

      const result = await apiGenerateOutreach(payload);
      setSubject(result.subject || '');
      setBody(result.body || '');
    } catch (err) {
      console.error('Failed to generate outreach email:', err);
      setError(err.message || 'Failed to generate email. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(`Subject: ${subject}\n\n${body}`);
      setLastCopied('Copied!');
      setTimeout(() => setLastCopied(''), 2000);
    } catch (err) {
      console.error('Copy failed', err);
      setLastCopied('Copy failed');
    }
  }

  if (!open) return null;

  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-start justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-5xl mt-10 p-8 relative">
        <div className="flex items-start justify-between gap-4 mb-6">
          <div>
            <h3 className="text-2xl font-semibold text-gray-900">Auto-generate outreach email</h3>
            <p className="text-base text-gray-500 mt-1">
              We will draft a concise, personalized note using your profile and this contact.
            </p>
          </div>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 transition text-2xl"
            aria-label="Close outreach modal"
          >
            ✕
          </button>
        </div>

        <div className="flex flex-col gap-6">
          {contacts.length > 1 && (
            <div>
              <label className="block text-base font-medium text-gray-700 mb-2">
                Contact
              </label>
              <select
                value={selectedContact?.id || ''}
                onChange={(e) => {
                  const id = e.target.value;
                  setSelectedContactId(id);
                  handleGenerate(id);
                }}
                className="w-full rounded-lg border border-gray-200 focus:border-blue-600 focus:ring-blue-600 px-4 py-3 text-base"
              >
                {contacts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} {c.title ? `• ${c.title}` : ''}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="flex items-center gap-3">
            <Button
              onClick={() => handleGenerate(selectedContact?.id)}
              disabled={loading || contacts.length === 0}
            >
              {loading ? 'Generating...' : 'Generate'}
            </Button>
            <Button
              variant="secondary"
              onClick={() => handleGenerate(selectedContact?.id)}
              disabled={loading || contacts.length === 0}
            >
              Regenerate
            </Button>
            <Button
              variant="secondary"
              onClick={handleCopy}
              disabled={!subject && !body}
            >
              Copy to clipboard
            </Button>
            {lastCopied && <span className="text-base text-green-600">{lastCopied}</span>}
          </div>

          {error && (
            <div className="text-base text-red-600 bg-red-50 border border-red-100 rounded-lg px-4 py-3">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 gap-6">
            <div>
              <label className="block text-lg font-medium text-gray-700 mb-2">Subject</label>
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full rounded-lg border border-gray-200 focus:border-blue-600 focus:ring-blue-600 px-4 py-3 text-xl"
                placeholder="Subject line"
              />
            </div>

            <div>
              <label className="block text-lg font-medium text-gray-700 mb-2">Body</label>
              <textarea
                value={body}
                onChange={(e) => setBody(e.target.value)}
                rows={12}
                className="w-full rounded-lg border border-gray-200 focus:border-blue-600 focus:ring-blue-600 px-4 py-3 text-xl"
                placeholder="Email body"
              />
            </div>
          </div>
        </div>

        {loading && (
          <div className="absolute inset-0 bg-white/60 flex items-center justify-center rounded-2xl">
            <div className="flex items-center gap-2 text-gray-700">
              <svg className="w-5 h-5 animate-spin" viewBox="0 0 24 24" fill="none">
                <circle
                  className="opacity-25"
                  cx="12"
                  cy="12"
                  r="10"
                  stroke="currentColor"
                  strokeWidth="4"
                />
                <path
                  className="opacity-75"
                  fill="currentColor"
                  d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"
                />
              </svg>
              <span>Generating...</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
