import { useEffect, useMemo, useState } from 'react';
import Button from './Button';
import { apiGenerateOutreach, apiMarkOutreachSent, apiGetDraft, apiSaveDraft } from '../lib/outreach.js';
import { apiSendEmail as apiSendGmailEmail, apiGetGmailStatus } from '../lib/gmail.js';
import { apiSendEmail as apiSendOutlookEmail, apiGetOutlookStatus } from '../lib/outlook.js';
import { useUserStore } from '../stores/userStore.js';

function formatRange(min, max) {
  if (!min && !max) return '';
  if (min && max) return `${min} to ${max}`;
  return min ? `From ${min}` : `Up to ${max}`;
}

const TONE_OPTIONS = [
  { value: 'professional', label: 'Professional', description: 'Formal and business-appropriate' },
  { value: 'friendly', label: 'Friendly', description: 'Warm and approachable while staying professional' },
  { value: 'direct', label: 'Direct', description: 'Concise and to the point' },
  { value: 'consultative', label: 'Consultative', description: 'Advisory and partnership-focused' },
];

const LENGTH_OPTIONS = [
  { value: 'concise', label: 'Concise', description: '80-120 words' },
  { value: 'standard', label: 'Standard', description: '120-180 words' },
  { value: 'detailed', label: 'Detailed', description: '180-250 words' },
];

const FORMALITY_OPTIONS = [
  { value: 'formal', label: 'Formal', description: 'Traditional business communication' },
  { value: 'semi-formal', label: 'Semi-formal', description: 'Professional but conversational' },
  { value: 'casual', label: 'Casual', description: 'Relaxed and personable' },
];

const DEFAULT_PREFERENCES = {
  tone: 'professional',
  length: 'standard',
  formality: 'semi-formal',
  customInstructions: '',
};

export default function ReachOutModal({
  open,
  onClose,
  company,
  contacts = [],
  defaultContactId = '',
  whyInterested = '',
  companyId = null,
  onOutreachSent = null,
}) {
  const { ensureUser } = useUserStore();
  const [selectedContactId, setSelectedContactId] = useState(defaultContactId);
  const [preferences, setPreferences] = useState(DEFAULT_PREFERENCES);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [customPrompt, setCustomPrompt] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [lastCopied, setLastCopied] = useState('');
  const [showMarkSentDialog, setShowMarkSentDialog] = useState(false);
  const [markingSent, setMarkingSent] = useState(false);
  const [sentAt, setSentAt] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [gmailConnected, setGmailConnected] = useState(false);
  const [outlookConnected, setOutlookConnected] = useState(false);
  const [manualEmail, setManualEmail] = useState('');
  const [showSendEmailDialog, setShowSendEmailDialog] = useState(false);
  const [sendingEmail, setSendingEmail] = useState(false);
  const [availabilitySlots, setAvailabilitySlots] = useState([
    { date: '', startTime: '', endTime: '' },
    { date: '', startTime: '', endTime: '' },
    { date: '', startTime: '', endTime: '' },
  ]);
  const [availabilityTimezone] = useState(() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    } catch {
      return '';
    }
  });

  const selectedContact = useMemo(() => {
    const match = contacts.find((c) => c.id === selectedContactId);
    return match || contacts[0] || null;
  }, [contacts, selectedContactId]);

  // Generate the default prompt based on current settings for display in advanced mode
  const generatedPromptPreview = useMemo(() => {
    const toneLabel = TONE_OPTIONS.find(t => t.value === preferences.tone)?.label || 'Professional';
    const lengthLabel = LENGTH_OPTIONS.find(l => l.value === preferences.length)?.description || '120-180 words';
    const formalityLabel = FORMALITY_OPTIONS.find(f => f.value === preferences.formality)?.label || 'Semi-formal';
    const hasAvailability = availabilitySlots.some(
      (slot) => slot.date && slot.startTime,
    );
    const ctaLine = hasAvailability
      ? '- Clear CTA: propose a short call using ONLY the provided availability windows (do not invent new times).'
      : '- Clear CTA: ask the recipient for their availability for a short call (do not suggest specific times).';
    
    return `Generate a ${toneLabel.toLowerCase()}, personalized outreach email for a PE firm.
You must only use provided facts; if a field is empty, keep wording generic.

Email requirements:
- Subject: 10 words or less, no emojis
- Body: ${lengthLabel}, plain text (no markdown)
- Tone: ${toneLabel} and ${formalityLabel.toLowerCase()}
- Reference 1-2 specific company details from summary/highlights
- Explain who we are and investment focus in 1-2 sentences
- ${ctaLine.slice(2)}
- Avoid salesy language/buzzwords
- If contact name is missing, start with "Hi there,"
${preferences.customInstructions ? `\nAdditional instructions: ${preferences.customInstructions}` : ''}`;
  }, [preferences, availabilitySlots]);

  // Load draft when modal opens or contact changes
  useEffect(() => {
    if (open && companyId && selectedContactId) {
      loadDraft(selectedContactId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, companyId, selectedContactId]);

  // Load Gmail and Outlook status when modal opens
  useEffect(() => {
    if (open) {
      loadGmailStatus();
      loadOutlookStatus();
    }
  }, [open]);

  // Set manual email when contact changes
  useEffect(() => {
    if (selectedContact?.email) {
      setManualEmail(selectedContact.email);
    } else {
      setManualEmail('');
    }
  }, [selectedContact]);

  // Reset state when modal opens
  useEffect(() => {
    if (open) {
      setSelectedContactId(defaultContactId || contacts[0]?.id || '');
      setError('');
      setLastCopied('');
      setShowAdvanced(false);
      setCustomPrompt('');
      setShowMarkSentDialog(false);
      setSuccessMessage('');
      setAvailabilitySlots([
        { date: '', startTime: '', endTime: '' },
        { date: '', startTime: '', endTime: '' },
        { date: '', startTime: '', endTime: '' },
      ]);
      const now = new Date();
      const year = now.getFullYear();
      const month = String(now.getMonth() + 1).padStart(2, '0');
      const day = String(now.getDate()).padStart(2, '0');
      const hours = String(now.getHours()).padStart(2, '0');
      const minutes = String(now.getMinutes()).padStart(2, '0');
      setSentAt(`${year}-${month}-${day}T${hours}:${minutes}`);
    }
  }, [open, defaultContactId, contacts]);

  function updateAvailabilitySlot(index, field, value) {
    setAvailabilitySlots((prev) =>
      prev.map((slot, i) =>
        i === index ? { ...slot, [field]: value } : slot,
      ),
    );
  }

  async function loadGmailStatus() {
    try {
      const status = await apiGetGmailStatus();
      setGmailConnected(status.connected);
    } catch (err) {
      console.error('Failed to load Gmail status:', err);
      setGmailConnected(false);
    }
  }

  async function loadOutlookStatus() {
    try {
      const status = await apiGetOutlookStatus();
      setOutlookConnected(status.connected);
    } catch (err) {
      console.error('Failed to load Outlook status:', err);
      setOutlookConnected(false);
    }
  }

  async function loadDraft(contactId) {
    if (!companyId || !contactId) return;
    
    try {
      const draft = await apiGetDraft(companyId, contactId);
      if (draft.subject || draft.body) {
        setSubject(draft.subject || '');
        setBody(draft.body || '');
        // Restore preferences if they exist
        if (draft.tone || draft.length || draft.formality || draft.customInstructions) {
          setPreferences({
            tone: draft.tone || DEFAULT_PREFERENCES.tone,
            length: draft.length || DEFAULT_PREFERENCES.length,
            formality: draft.formality || DEFAULT_PREFERENCES.formality,
            customInstructions: draft.customInstructions || '',
          });
        }
      } else {
        // No draft exists, reset to empty
        setSubject('');
        setBody('');
      }
    } catch (err) {
      console.error('Failed to load draft:', err);
      // Don't show error for draft loading failures, just use empty state
    }
  }

  async function saveDraftToServer(contactId, subjectValue, bodyValue) {
    if (!companyId || !contactId) return;
    
    try {
      await apiSaveDraft({
        companyId,
        contactId,
        subject: subjectValue,
        body: bodyValue,
        tone: preferences.tone,
        length: preferences.length,
        formality: preferences.formality,
        customInstructions: preferences.customInstructions,
      });
    } catch (err) {
      console.error('Failed to save draft:', err);
      // Don't show error for draft saving failures
    }
  }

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
        // Include customization preferences
        preferences: {
          tone: preferences.tone,
          length: preferences.length,
          formality: preferences.formality,
          customInstructions: preferences.customInstructions,
          customPrompt: showAdvanced && customPrompt.trim() ? customPrompt.trim() : null,
        },
        availability: {
          slots: availabilitySlots
            .map((slot) => ({
              date: (slot.date || '').trim(),
              startTime: (slot.startTime || '').trim(),
              endTime: (slot.endTime || '').trim(),
            }))
            .filter((slot) => slot.date && slot.startTime),
          timezone: availabilityTimezone || '',
        },
      };

      const result = await apiGenerateOutreach(payload);
      const newSubject = result.subject || '';
      const newBody = result.body || '';
      setSubject(newSubject);
      setBody(newBody);
      // Save draft after generating
      await saveDraftToServer(contactId, newSubject, newBody);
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

  function updatePreference(key, value) {
    setPreferences(prev => ({ ...prev, [key]: value }));
  }

  function handleOpenMarkSentDialog() {
    if (!subject && !body) {
      setError('Please generate or enter email content before marking as sent.');
      return;
    }
    setError('');
    setShowMarkSentDialog(true);
  }

  function handleOpenSendEmailDialog() {
    if (!subject || !body) {
      setError('Please generate or enter email content before sending.');
      return;
    }
    
    const emailToUse = manualEmail.trim();
    if (!emailToUse) {
      setError('Please enter a recipient email address.');
      return;
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(emailToUse)) {
      setError('Please enter a valid email address.');
      return;
    }

    setError('');
    setShowSendEmailDialog(true);
  }

  async function handleSendEmail() {
    const emailToUse = manualEmail.trim();
    if (!emailToUse || !subject || !body) {
      setError('Email, subject, and body are required.');
      return;
    }

    // Determine which provider to use (prefer Outlook if both connected, otherwise Gmail)
    const emailProvider = outlookConnected ? 'outlook' : gmailConnected ? 'gmail' : null;

    if (!emailProvider) {
      setError('No email provider connected. Please connect your Gmail or Outlook account in your profile settings.');
      return;
    }

    setSendingEmail(true);
    setError('');
    try {
      // Send email via Gmail or Outlook API
      const sendFunction = emailProvider === 'outlook' ? apiSendOutlookEmail : apiSendGmailEmail;
      await sendFunction({
        to: emailToUse,
        subject,
        body,
        provider: emailProvider,
      });

      // Mark as sent in the system
      if (companyId && selectedContact?.id) {
        try {
          await apiMarkOutreachSent({
            companyId,
            contactId: selectedContact.id,
            sentAt: new Date().toISOString(),
            subject,
            body,
          });
        } catch (err) {
          console.error('Failed to mark as sent:', err);
          // Don't fail the whole operation if marking fails
        }
      }

      setSuccessMessage('Email sent successfully!');
      setShowSendEmailDialog(false);
      
      // Call callback to refresh outreach data
      if (onOutreachSent) {
        await onOutreachSent();
      }
      
      setTimeout(() => {
        onClose();
      }, 2000);
    } catch (err) {
      console.error('Failed to send email:', err);
      if (err.message?.includes('not connected') || err.message?.includes('NO_EMAIL_PROVIDER_CONNECTED')) {
        setError('No email provider connected. Please connect your Gmail or Outlook account in your profile settings.');
      } else {
        setError(err.message || 'Failed to send email. Please try again.');
      }
    } finally {
      setSendingEmail(false);
    }
  }

  async function handleMarkSent() {
    if (!companyId || !selectedContact?.id) {
      setError('Company ID or contact ID is missing.');
      return;
    }

    if (!sentAt) {
      setError('Please select a sent date and time.');
      return;
    }

    const sentDate = new Date(sentAt);
    const now = new Date();
    const diffMinutes = (sentDate - now) / (1000 * 60);
    if (diffMinutes > 5) {
      const confirmFuture = confirm(
        `The selected time is ${Math.round(diffMinutes)} minutes in the future. Continue anyway?`
      );
      if (!confirmFuture) return;
    }

    setMarkingSent(true);
    setError('');
    try {
      await apiMarkOutreachSent({
        companyId,
        contactId: selectedContact.id,
        sentAt: sentDate.toISOString(),
        subject,
        body,
      });

      setSuccessMessage('Outreach marked as sent.');
      setShowMarkSentDialog(false);
      
      // Call callback to refresh outreach data
      if (onOutreachSent) {
        await onOutreachSent();
      }
      
      setTimeout(() => {
        onClose();
      }, 1500);
    } catch (err) {
      console.error('Failed to mark as sent:', err);
      setError(err.message || 'Failed to mark outreach as sent. Please try again.');
    } finally {
      setMarkingSent(false);
    }
  }

  if (!open) return null;

  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-start justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-5xl mt-10 p-8 relative">
        <div className="flex items-start justify-between gap-4 mb-6">
          <div>
            <h3 className="text-2xl font-semibold text-gray-900">
              Customize your outreach
            </h3>
            <p className="text-base text-gray-500 mt-1">
              Adjust the style and tone, or use defaults for a professional email.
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
            {/* Contact Selection */}
            {contacts.length > 1 && (
              <div>
                <label className="block text-base font-medium text-gray-700 mb-2">
                  Contact
                </label>
                <select
                  value={selectedContact?.id || ''}
                  onChange={(e) => {
                    const newContactId = e.target.value;
                    // Save current draft before switching
                    if (companyId && selectedContactId && (subject || body)) {
                      saveDraftToServer(selectedContactId, subject, body);
                    }
                    setSelectedContactId(newContactId);
                  }}
                  className="w-full rounded-lg border border-gray-200 focus:border-emerald-600 focus:ring-emerald-600 px-4 py-3 text-base"
                >
                  {contacts.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} {c.title ? `• ${c.title}` : ''}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Tone Selection */}
            <div>
              <label className="block text-base font-medium text-gray-700 mb-3">
                Tone
              </label>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {TONE_OPTIONS.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => updatePreference('tone', option.value)}
                    className={`p-4 rounded-xl border-2 text-left transition-all ${
                      preferences.tone === option.value
                        ? 'border-emerald-600 bg-emerald-50'
                        : 'border-gray-200 hover:border-gray-300 bg-white'
                    }`}
                  >
                    <div className={`font-medium ${preferences.tone === option.value ? 'text-emerald-700' : 'text-gray-900'}`}>
                      {option.label}
                    </div>
                    <div className="text-xs text-gray-500 mt-1">{option.description}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Length Selection */}
            <div>
              <label className="block text-base font-medium text-gray-700 mb-3">
                Length
              </label>
              <div className="grid grid-cols-3 gap-3">
                {LENGTH_OPTIONS.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => updatePreference('length', option.value)}
                    className={`p-4 rounded-xl border-2 text-left transition-all ${
                      preferences.length === option.value
                        ? 'border-emerald-600 bg-emerald-50'
                        : 'border-gray-200 hover:border-gray-300 bg-white'
                    }`}
                  >
                    <div className={`font-medium ${preferences.length === option.value ? 'text-emerald-700' : 'text-gray-900'}`}>
                      {option.label}
                    </div>
                    <div className="text-xs text-gray-500 mt-1">{option.description}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Formality Selection */}
            <div>
              <label className="block text-base font-medium text-gray-700 mb-3">
                Formality
              </label>
              <div className="grid grid-cols-3 gap-3">
                {FORMALITY_OPTIONS.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => updatePreference('formality', option.value)}
                    className={`p-4 rounded-xl border-2 text-left transition-all ${
                      preferences.formality === option.value
                        ? 'border-emerald-600 bg-emerald-50'
                        : 'border-gray-200 hover:border-gray-300 bg-white'
                    }`}
                  >
                    <div className={`font-medium ${preferences.formality === option.value ? 'text-emerald-700' : 'text-gray-900'}`}>
                      {option.label}
                    </div>
                    <div className="text-xs text-gray-500 mt-1">{option.description}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Additional Instructions */}
            <div>
              <label className="block text-base font-medium text-gray-700 mb-2">
                Additional Instructions <span className="text-gray-400 font-normal">(optional)</span>
              </label>
              <textarea
                value={preferences.customInstructions}
                onChange={(e) => updatePreference('customInstructions', e.target.value)}
                placeholder="E.g., 'Mention our recent acquisition of XYZ' or 'Focus on their sustainability initiatives'"
                rows={3}
                className="w-full rounded-lg border border-gray-200 focus:border-emerald-600 focus:ring-emerald-600 px-4 py-3 text-base"
              />
            </div>

            {/* Availability windows */}
            <div>
              <label className="block text-base font-medium text-gray-700 mb-2">
                Proposed times for a call <span className="text-gray-400 font-normal">(optional)</span>
              </label>
              <p className="text-xs text-gray-500 mb-3">
                Choose up to three specific windows you&apos;re available. The email will use only these times.
              </p>
              <div className="space-y-2">
                {availabilitySlots.map((slot, index) => (
                  <div key={index} className="grid grid-cols-1 md:grid-cols-3 gap-2">
                    <div>
                      <label className="block text-xs font-medium text-gray-600 mb-1">Date</label>
                      <input
                        type="date"
                        value={slot.date}
                        onChange={(e) => updateAvailabilitySlot(index, 'date', e.target.value)}
                        className="w-full rounded-lg border border-gray-200 focus:border-emerald-600 focus:ring-emerald-600 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-gray-600 mb-1">Start time</label>
                      <input
                        type="time"
                        value={slot.startTime}
                        onChange={(e) => updateAvailabilitySlot(index, 'startTime', e.target.value)}
                        className="w-full rounded-lg border border-gray-200 focus:border-emerald-600 focus:ring-emerald-600 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-gray-600 mb-1">End time (optional)</label>
                      <input
                        type="time"
                        value={slot.endTime}
                        onChange={(e) => updateAvailabilitySlot(index, 'endTime', e.target.value)}
                        className="w-full rounded-lg border border-gray-200 focus:border-emerald-600 focus:ring-emerald-600 px-3 py-2 text-sm"
                      />
                    </div>
                  </div>
                ))}
              </div>
              {availabilityTimezone && (
                <p className="text-xs text-gray-500 mt-2">
                  Times are interpreted in your local timezone: {availabilityTimezone}.
                </p>
              )}
            </div>

            {/* Advanced: Custom Prompt */}
            <div className="border-t border-gray-200 pt-4">
              <button
                type="button"
                onClick={() => {
                  setShowAdvanced(!showAdvanced);
                  if (!showAdvanced && !customPrompt) {
                    setCustomPrompt(generatedPromptPreview);
                  }
                }}
                className="flex items-center gap-2 text-sm font-medium text-gray-600 hover:text-gray-900 transition"
              >
                <svg
                  className={`w-4 h-4 transition-transform ${showAdvanced ? 'rotate-90' : ''}`}
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
                Advanced: Edit full prompt
              </button>
              
              {showAdvanced && (
                <div className="mt-4">
                  <div className="flex items-center justify-between mb-2">
                    <label className="block text-sm font-medium text-gray-700">
                      Custom Prompt
                    </label>
                    <button
                      type="button"
                      onClick={() => setCustomPrompt(generatedPromptPreview)}
                      className="text-xs text-emerald-600 hover:text-emerald-700"
                    >
                      Reset to default
                    </button>
                  </div>
                  <textarea
                    value={customPrompt}
                    onChange={(e) => setCustomPrompt(e.target.value)}
                    rows={10}
                    className="w-full rounded-lg border border-gray-200 focus:border-emerald-600 focus:ring-emerald-600 px-4 py-3 text-sm font-mono bg-gray-50"
                    placeholder="Enter your custom prompt..."
                  />
                  <p className="text-xs text-gray-500 mt-2">
                    This prompt will be sent to the AI. Company and contact details will be automatically appended.
                  </p>
                </div>
              )}
            </div>

            {/* Generated Email Section - Show when subject/body exists */}
            {(subject || body) && (
              <>
                <div className="border-t border-gray-200 pt-6 mt-4">
                  <div className="flex items-center justify-between mb-4">
                    <h4 className="text-lg font-semibold text-gray-900">Generated Email</h4>
                    {lastCopied && <span className="text-sm text-green-600">{lastCopied}</span>}
                  </div>

                  {/* Contact Info Banner */}
                  {selectedContact && (
                    <div className="flex items-center gap-3 bg-gray-50 rounded-lg p-3 mb-4">
                      <div className="text-sm text-gray-600">
                        <span className="font-medium text-gray-900">{selectedContact.name}</span>
                        {selectedContact.title && <span> • {selectedContact.title}</span>}
                      </div>
                    </div>
                  )}

                  {/* Email Input */}
                  <div className="mb-4">
                    <label className="block text-base font-medium text-gray-700 mb-2">
                      Recipient Email <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="email"
                      value={manualEmail}
                      onChange={(e) => setManualEmail(e.target.value)}
                      className="w-full rounded-lg border border-gray-200 focus:border-emerald-600 focus:ring-emerald-600 px-4 py-3 text-base"
                      placeholder="Enter recipient email address"
                      required
                    />
                    {!selectedContact?.email && (
                      <p className="text-xs text-gray-500 mt-1">
                        No email found for this contact. Please enter manually.
                      </p>
                    )}
                  </div>

                  {/* Subject */}
                  <div className="mb-4">
                    <label className="block text-base font-medium text-gray-700 mb-2">Subject</label>
                    <input
                      type="text"
                      value={subject}
                      onChange={(e) => {
                        setSubject(e.target.value);
                        // Auto-save draft on change
                        if (companyId && selectedContactId) {
                          saveDraftToServer(selectedContactId, e.target.value, body);
                        }
                      }}
                      className="w-full rounded-lg border border-gray-200 focus:border-emerald-600 focus:ring-emerald-600 px-4 py-3 text-base"
                      placeholder="Subject line"
                    />
                  </div>

                  {/* Body */}
                  <div className="mb-4">
                    <label className="block text-base font-medium text-gray-700 mb-2">Body</label>
                    <textarea
                      value={body}
                      onChange={(e) => {
                        setBody(e.target.value);
                        // Auto-save draft on change
                        if (companyId && selectedContactId) {
                          saveDraftToServer(selectedContactId, subject, e.target.value);
                        }
                      }}
                      rows={12}
                      className="w-full rounded-lg border border-gray-200 focus:border-emerald-600 focus:ring-emerald-600 px-4 py-3 text-base"
                      placeholder="Email body"
                    />
                  </div>

                  {/* Send Email Confirmation Dialog */}
                  {showSendEmailDialog && (
                    <div className="border border-emerald-200 rounded-lg p-4 bg-emerald-50 mb-4">
                      <h5 className="font-semibold text-gray-900 mb-2">Confirm Send Email</h5>
                      <div className="text-sm text-gray-700 mb-4 space-y-1">
                        <p><span className="font-medium">To:</span> {manualEmail}</p>
                        <p><span className="font-medium">Subject:</span> {subject}</p>
                      </div>
                      <p className="text-sm text-gray-600 mb-4">
                        Are you sure you want to send this email? This action cannot be undone.
                      </p>
                      <div className="flex items-center gap-3">
                        <Button
                          variant="secondary"
                          onClick={() => setShowSendEmailDialog(false)}
                          disabled={sendingEmail}
                        >
                          Cancel
                        </Button>
                        <Button
                          onClick={handleSendEmail}
                          disabled={sendingEmail}
                        >
                          {sendingEmail ? 'Sending...' : 'Send Email'}
                        </Button>
                      </div>
                    </div>
                  )}

                  {/* Mark as Sent Dialog */}
                  {showMarkSentDialog && (
                    <div className="border border-gray-200 rounded-lg p-4 bg-gray-50 mb-4">
                      <div className="mb-4">
                        <label className="block text-sm font-medium text-gray-700 mb-2">
                          Sent at <span className="text-red-500">*</span>
                        </label>
                        <input
                          type="datetime-local"
                          value={sentAt}
                          onChange={(e) => setSentAt(e.target.value)}
                          className="w-full rounded-lg border border-gray-200 focus:border-emerald-600 focus:ring-emerald-600 px-4 py-2 text-base"
                          required
                        />
                        <p className="text-xs text-gray-500 mt-1">
                          This updates your outreach timeline and follow-up reminders.
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <Button
                          variant="secondary"
                          onClick={() => setShowMarkSentDialog(false)}
                          disabled={markingSent}
                        >
                          Cancel
                        </Button>
                        <Button
                          onClick={handleMarkSent}
                          disabled={markingSent || !sentAt}
                        >
                          {markingSent ? 'Saving...' : 'Save'}
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}

            {/* Error Message */}
            {error && (
              <div className="text-base text-red-600 bg-red-50 border border-red-100 rounded-lg px-4 py-3">
                {error}
              </div>
            )}

            {/* Success Message */}
            {successMessage && (
              <div className="text-base text-green-600 bg-green-50 border border-green-100 rounded-lg px-4 py-3">
                {successMessage}
              </div>
            )}

            {/* Action Buttons */}
            <div className="flex items-center justify-between pt-4 border-t border-gray-200 gap-3">
              <Button variant="secondary" onClick={onClose} className="flex-shrink-0">
                Cancel
              </Button>
              <div className="flex items-center gap-2 flex-wrap">
                {(subject || body) && (
                  <>
                    <Button
                      variant="secondary"
                      onClick={handleCopy}
                      disabled={!subject && !body}
                      className="flex-shrink-0 whitespace-nowrap"
                    >
                      Copy
                    </Button>
                    <Button
                      onClick={(gmailConnected || outlookConnected) ? handleOpenSendEmailDialog : () => {
                        setError('Please connect your Gmail or Outlook account in your profile settings to send emails.');
                        onClose();
                        window.location.href = '/investor-profile';
                      }}
                      disabled={!subject || !body || !manualEmail.trim() || sendingEmail || showSendEmailDialog}
                      title={!(gmailConnected || outlookConnected) ? 'Connect Gmail or Outlook to send emails' : `Send email via ${outlookConnected ? 'Outlook' : 'Gmail'}`}
                      className="flex-shrink-0 whitespace-nowrap"
                    >
                      {(gmailConnected || outlookConnected) ? 'Send' : 'Send (Connect)'}
                    </Button>
                    {companyId && (
                      <Button
                        variant="secondary"
                        onClick={handleOpenMarkSentDialog}
                        disabled={!subject && !body || markingSent || showMarkSentDialog || sendingEmail}
                        className="flex-shrink-0 whitespace-nowrap"
                      >
                        Mark Sent
                      </Button>
                    )}
                  </>
                )}
                <Button
                  onClick={() => handleGenerate(selectedContact?.id)}
                  disabled={loading || contacts.length === 0}
                  className="flex-shrink-0 whitespace-nowrap"
                >
                  {loading ? (
                    <span className="flex items-center gap-2">
                      <svg className="w-4 h-4 animate-spin" viewBox="0 0 24 24" fill="none">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
                      </svg>
                      {subject || body ? 'Regenerating...' : 'Generating...'}
                    </span>
                  ) : (
                    subject || body ? 'Regenerate' : 'Generate'
                  )}
                </Button>
              </div>
            </div>
          </div>

        {/* Loading Overlay */}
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
              <span>Generating your personalized email...</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
