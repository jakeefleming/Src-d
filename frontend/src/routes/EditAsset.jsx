import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import Header from '../components/Header';
import Button from '../components/Button';
import { usePortfolioStore } from '../stores/portfolioStore.js';

function EditAsset() {
  const navigate = useNavigate();
  const { id } = useParams();
  const { assets, loadAssets, updateAsset } = usePortfolioStore();

  const existing = useMemo(() => assets.find(a => (a._id || a.id) === id), [assets, id]);
  const [form, setForm] = useState({ name: '', industry: '', entryDate: '', value: '', stage: '' });
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!existing) {
      loadAssets();
    } else {
      setForm({
        name: existing.name || '',
        industry: existing.industry || '',
        entryDate: existing.entryDate || new Date().toISOString().slice(0, 10),
        value: existing.value ?? '',
        stage: existing.stage || '',
      });
    }
  }, [existing, loadAssets]);

  function update(field, value) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  async function onSubmit(e) {
    e.preventDefault();
    if (!form.name.trim()) return;
    setSubmitting(true);
    try {
      await updateAsset(id, {
        name: form.name.trim(),
        industry: form.industry || 'Uncategorized',
        entryDate: form.entryDate,
        value: Number(form.value || 0),
        stage: form.stage || 'New',
      });
      navigate('/portfolio');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <Header />
      <main className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="mb-6">
          <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">Edit Asset</h1>
          <p className="text-gray-600 mt-1">Update portfolio asset details</p>
        </div>

        <form onSubmit={onSubmit} className="bg-white rounded-xl shadow p-6 space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Name</label>
            <input
              value={form.name}
              onChange={(e) => update('name', e.target.value)}
              required
              className="w-full rounded-lg border-gray-300 focus:border-blue-500 focus:ring-blue-500 px-3 py-2"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Industry</label>
            <input
              value={form.industry}
              onChange={(e) => update('industry', e.target.value)}
              className="w-full rounded-lg border-gray-300 focus:border-blue-500 focus:ring-blue-500 px-3 py-2"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Entry Date</label>
              <input
                type="date"
                value={form.entryDate}
                onChange={(e) => update('entryDate', e.target.value)}
                className="w-full rounded-lg border-gray-300 focus:border-blue-500 focus:ring-blue-500 px-3 py-2"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Value</label>
              <input
                type="number"
                min="0"
                step="1"
                value={form.value}
                onChange={(e) => update('value', e.target.value)}
                className="w-full rounded-lg border-gray-300 focus:border-blue-500 focus:ring-blue-500 px-3 py-2"
              />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Stage</label>
            <input
              value={form.stage}
              onChange={(e) => update('stage', e.target.value)}
              className="w-full rounded-lg border-gray-300 focus:border-blue-500 focus:ring-blue-500 px-3 py-2"
            />
          </div>

          <div className="flex items-center gap-3 pt-2">
            <Button type="button" variant="secondary" onClick={() => navigate('/portfolio')} disabled={submitting}>Cancel</Button>
            <Button type="submit" disabled={submitting}>{submitting ? 'Saving...' : 'Save Changes'}</Button>
          </div>
        </form>
      </main>
    </div>
  );
}

export default EditAsset;


