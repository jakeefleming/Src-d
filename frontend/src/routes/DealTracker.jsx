import { useEffect, useMemo, useRef, useState } from 'react';
import Header from '../components/Header';
import Button from '../components/Button';
import { Link } from 'react-router-dom';
import { useTargetStore } from '../stores/targetStore.js';

const STAGES = [
  { id: 'outreach', label: 'Outreach', colBg: 'bg-slate-50/80', colBorder: 'border-slate-200', headerBg: 'bg-slate-700', headerText: 'text-white', accentBar: 'border-l-slate-600' },
  { id: 'engaged', label: 'Engaged', colBg: 'bg-indigo-50/70', colBorder: 'border-indigo-200', headerBg: 'bg-indigo-600', headerText: 'text-white', accentBar: 'border-l-indigo-600' },
  { id: 'diligence', label: 'Diligence', colBg: 'bg-amber-50/70', colBorder: 'border-amber-200', headerBg: 'bg-amber-600', headerText: 'text-white', accentBar: 'border-l-amber-600' },
  { id: 'ioi', label: 'IOI', colBg: 'bg-teal-50/70', colBorder: 'border-teal-200', headerBg: 'bg-teal-600', headerText: 'text-white', accentBar: 'border-l-teal-600' },
];

function slugify(name) {
  return (name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
}

function DealCard({ target, onDelete, accentBar = 'border-l-slate-500' }) {
  return (
    <Link
      to={`/company/${slugify(target.company)}`}
      className={`block bg-white rounded-lg shadow border border-gray-200 hover:-translate-y-0.5 hover:shadow-lg hover:border-gray-300 transition-all duration-200 cursor-pointer group relative py-2.5 pl-3 pr-3 border-l-4 ${accentBar}`}
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData('text/plain', target.id);
        e.dataTransfer.effectAllowed = 'move';
      }}
    >
      <button
        onClick={(e) => {
          e.preventDefault();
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

      <div className="font-semibold text-gray-900 text-base mb-1.5 pr-6 group-hover:text-gray-700">
        {target.company}
      </div>

      <div className="text-[15px] font-medium text-gray-700 mb-1">
        {target.industry || '—'}
      </div>

      <div className="text-[15px] text-gray-600 mb-1">
        Last contacted: {target.lastContacted ? new Date(target.lastContacted).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : 'Not yet'}
      </div>

      {target.score != null && target.score !== '' && (
        <div className="text-[13px] text-gray-400 mt-0.5 pl-1">
          Fit {typeof target.score === 'number' && target.score <= 1
            ? `${Math.round(target.score * 100)}%`
            : `${Math.round(Number(target.score))}%`}
        </div>
      )}
    </Link>
  );
}

function Column({ stage, targets, onDropTarget, onDeleteTarget }) {
  return (
    <div
      className={`w-72 shrink-0 rounded-xl border ${stage.colBg} ${stage.colBorder} p-3`}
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
        <div className={`px-4 py-2 rounded-lg text-base font-bold ${stage.headerBg} ${stage.headerText}`}>
          {stage.label}
        </div>
        <span className="text-sm text-gray-500">{targets.length}</span>
      </div>
      <div className="space-y-2">
        {targets.map((t) => (
          <DealCard key={t.id} target={t} onDelete={onDeleteTarget} accentBar={stage.accentBar} />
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
              className="w-full sm:w-72 rounded-lg border-gray-300 focus:border-emerald-500 focus:ring-emerald-500 px-3 py-2"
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
            <p className="text-sm text-gray-400">Go to <Link to="/targets" className="text-emerald-600 hover:underline">Top Targets</Link> to select companies for outreach.</p>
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
