import { useEffect, useMemo, useRef, useState } from 'react';
import Header from '../components/Header';
import Button from '../components/Button';
import { Link } from 'react-router-dom';
import { useTargetStore } from '../stores/targetStore.js';

const STAGES = [
  { id: 'outreach', label: 'Outreach', color: 'bg-sky-50 border-sky-200', accent: 'bg-sky-100 text-sky-800' },
  { id: 'engaged', label: 'Engaged', color: 'bg-emerald-50 border-emerald-200', accent: 'bg-emerald-100 text-emerald-800' },
  { id: 'diligence', label: 'Diligence', color: 'bg-amber-50 border-amber-200', accent: 'bg-amber-100 text-amber-800' },
  { id: 'ioi', label: 'IOI', color: 'bg-violet-50 border-violet-200', accent: 'bg-violet-100 text-violet-800' },
  // { id: 'loi', label: 'LOI', color: 'bg-rose-50 border-rose-200', accent: 'bg-rose-100 text-rose-800' },
];

function slugify(name) {
  return (name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
}

function DealCard({ target, onDelete }) {
  return (
    <div
      className="bg-white rounded-lg shadow p-3 border border-gray-100 hover:shadow-md transition relative"
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData('text/plain', target.id);
        e.dataTransfer.effectAllowed = 'move';
      }}
    >
      <button
        onClick={(e) => {
          e.stopPropagation();
          onDelete(target.id, target.company);
        }}
        className="absolute top-2 right-2 p-1 text-gray-400 hover:text-red-500 transition-colors"
        aria-label="Delete target"
      >
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
        </svg>
      </button>
      <div className="font-semibold text-gray-900 mb-2 pr-6">
        <Link to={`/company/${slugify(target.company)}`} className="hover:underline">
          {target.company}
        </Link>
      </div>
      <div className="text-sm text-gray-600 mb-2">{target.description || 'No description'}</div>
      {target.industry && (
        <div className="text-xs text-gray-500 mb-1">Industry: {target.industry}</div>
      )}
      {!target.description && !target.industry && (
        <div className="text-xs text-gray-400 italic">No additional information available</div>
      )}
      <div className="text-xs text-gray-500">
        Last contacted: {target.lastContacted ? new Date(target.lastContacted).toLocaleDateString() : 'Not yet'}
      </div>
    </div>
  );
}

function Column({ stage, targets, onDropTarget, onDeleteTarget }) {
  return (
    <div
      className={`w-72 shrink-0 rounded-xl border ${stage.color} p-3`}
      onDragOver={(e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
      }}
      onDrop={(e) => {
        e.preventDefault();
        const id = e.dataTransfer.getData('text/plain');
        if (id) onDropTarget(id, stage.id);
      }}
    >
      <div className="flex items-center justify-between mb-3">
        <div className={`px-3 py-1 rounded-full text-base font-bold ${stage.accent}`}>{stage.label}</div>
        <span className="text-sm text-gray-500">{targets.length}</span>
      </div>
      <div className="space-y-3">
        {targets.map((t) => (
          <DealCard key={t.id} target={t} onDelete={onDeleteTarget} />
        ))}
      </div>
    </div>
  );
}

function DealTracker() {
  const [query, setQuery] = useState('');
  const [deleteModal, setDeleteModal] = useState(null); // { targetId, companyName } or null
  const { pipelineTargets, loading, error, loadPipelineTargets, updateTarget, deleteTarget } = useTargetStore();

  const loadPipelineTargetsRef = useRef(loadPipelineTargets);

  useEffect(() => {
    loadPipelineTargetsRef.current = loadPipelineTargets;
  }, [loadPipelineTargets]);

  useEffect(() => {
    loadPipelineTargetsRef.current().catch(() => {});
  }, []);

  const filteredTargets = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return pipelineTargets;
    return pipelineTargets.filter(t => {
      const company = t.name || '';
      const stage = t.stage || '';
      return company.toLowerCase().includes(q) || stage.toLowerCase().includes(q);
    });
  }, [pipelineTargets, query]);

  const listByStage = useMemo(() => {
    const groups = { outreach: [], engaged: [], diligence: [], ioi: [], loi: [] };
    for (const t of filteredTargets) {
      const stage = t.stage || 'outreach';
      if (groups[stage]) {
        const scraped = t.scrapedData || {};
        groups[stage].push({
        id: t._id || t.id,
        company: t.name,
        stage: t.stage,
        description: t.description || scraped.description || scraped.summary || scraped.products || '',
        lastContacted: t.lastContacted || null,
        industry: t.industry || scraped.industry || scraped.sector || '',
        location: t.location || scraped.location || scraped.city || '',
        headcount: t.headcount || scraped.headcount || scraped.employees || 0,
        score: t.score || scraped.score || scraped.fit_score || 0,
        });
      }
    }
    return groups;
  }, [filteredTargets]);

  const handleDrop = async (targetId, newStage) => {
    const target = pipelineTargets.find(t => (t._id === targetId || t.id === targetId));
    if (!target || target.stage === newStage) return;
    try {
      await updateTarget(targetId, { stage: newStage });
    } catch (err) {
      console.error('Failed to update target:', err);
    }
  };

  const handleDeleteClick = (targetId, companyName) => {
    setDeleteModal({ targetId, companyName });
  };

  const handleDeleteConfirm = async () => {
    if (!deleteModal) return;
    try {
      await deleteTarget(deleteModal.targetId);
      setDeleteModal(null);
    } catch (err) {
      console.error('Failed to delete target:', err);
    }
  };

  const handleDeleteCancel = () => {
    setDeleteModal(null);
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <Header />
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-6">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">Deal Tracker</h1>
            <p className="text-gray-600 mt-1">Visualize your sourcing pipeline</p>
            <p className="text-sm text-gray-500 mt-1">Select targets from Top Targets to add them to your pipeline</p>
          </div>
          <div className="flex items-center gap-3 w-full sm:w-auto">
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by company or stage..."
              className="w-full sm:w-72 rounded-lg border-gray-300 focus:border-blue-500 focus:ring-blue-500 px-3 py-2"
            />
          </div>
        </div>

        {error && (
          <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">
            {error}
          </div>
        )}

        {loading && pipelineTargets.length === 0 && (
          <div className="text-center py-12 text-gray-500">
            Loading pipeline targets...
          </div>
        )}

        {!loading && pipelineTargets.length === 0 && (
          <div className="text-center py-12">
            <p className="text-gray-500 mb-4">No targets in your pipeline yet.</p>
            <p className="text-sm text-gray-400">Go to <Link to="/targets" className="text-blue-600 hover:underline">Top Targets</Link> to select companies for outreach.</p>
          </div>
        )}

        <div className="overflow-x-auto pb-4">
          <div className="flex gap-4 min-w-max">
            {STAGES.map((s) => (
              <Column 
                key={s.id} 
                stage={s} 
                targets={listByStage[s.id] || []} 
                onDropTarget={handleDrop}
                onDeleteTarget={handleDeleteClick}
              />
            ))}
          </div>
        </div>

        {/* Delete Confirmation Modal */}
        {deleteModal && (
          <div 
            className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50"
            onClick={handleDeleteCancel}
          >
            <div 
              className="bg-white rounded-xl shadow-xl p-6 max-w-md w-full mx-4"
              onClick={(e) => e.stopPropagation()}
            >
              <h2 className="text-xl font-bold text-gray-900 mb-4">Delete Target</h2>
              <p className="text-gray-600 mb-6">
                Are you sure you want to delete <span className="font-semibold">{deleteModal.companyName}</span>? This removes the company from your pipeline and Top Targets. This action cannot be undone.
              </p>
              <div className="flex justify-end gap-3">
                <Button 
                  variant="secondary" 
                  onClick={handleDeleteCancel}
                  className="px-2 py-1 text-sm"
                >
                  Cancel
                </Button>
                <Button 
                  variant="danger" 
                  onClick={handleDeleteConfirm}
                  className="px-2 py-1 text-sm"
                >
                  Yes, Delete
                </Button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

export default DealTracker;
