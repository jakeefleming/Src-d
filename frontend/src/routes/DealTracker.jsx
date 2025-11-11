import { useMemo, useState } from 'react';
import Header from '../components/Header';
import Button from '../components/Button';
import { Link } from 'react-router-dom';

const STAGES = [
  { id: 'outreach', label: 'Outreach', color: 'bg-sky-50 border-sky-200', accent: 'bg-sky-100 text-sky-800' },
  { id: 'engaged', label: 'Engaged', color: 'bg-emerald-50 border-emerald-200', accent: 'bg-emerald-100 text-emerald-800' },
  { id: 'diligence', label: 'Diligence', color: 'bg-amber-50 border-amber-200', accent: 'bg-amber-100 text-amber-800' },
  { id: 'ioi', label: 'IOI', color: 'bg-violet-50 border-violet-200', accent: 'bg-violet-100 text-violet-800' },
  { id: 'loi', label: 'LOI', color: 'bg-rose-50 border-rose-200', accent: 'bg-rose-100 text-rose-800' },
];

function slugify(name) {
  return (name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
}

function DealCard({ deal }) {
  return (
    <div
      className="bg-white rounded-lg shadow p-3 border border-gray-100 hover:shadow-md transition"
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData('text/plain', deal.id);
        e.dataTransfer.effectAllowed = 'move';
      }}
    >
      <div className="font-semibold text-gray-900 mb-2">
        <Link to={`/company/${slugify(deal.company)}`} className="hover:underline">
          {deal.company}
        </Link>
      </div>
      <div className="text-sm text-gray-600 mb-2">{deal.description}</div>
      <div className="text-xs text-gray-500">
        Last outreached: {deal.lastContacted || 'No date'}
      </div>
    </div>
  );
}

function Column({ stage, deals, onDropDeal }) {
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
        if (id) onDropDeal(id, stage.id);
      }}
    >
      <div className="flex items-center justify-between mb-3">
        <div className={`px-3 py-1 rounded-full text-base font-bold ${stage.accent}`}>{stage.label}</div>
        <span className="text-sm text-gray-500">{deals.length}</span>
      </div>
      <div className="space-y-3">
        {deals.map((d) => (
          <DealCard key={d.id} deal={d} />
        ))}
      </div>
    </div>
  );
}

function DealTracker() {
  const [query, setQuery] = useState('');
  const [dealsById, setDealsById] = useState(() => {
    // mock data (8–10 deals)
    const seed = [
      { id: 'd1', company: 'Acme Health', stage: 'outreach', description: 'Developer of AI-driven diagnostics for hospitals. Improving clinical workflows and patient outcomes.', lastContacted: '2025-10-21' },
      { id: 'd2', company: 'Nimbus AI', stage: 'engaged', description: 'Platform for automated ML operations and model observability. Helps teams deploy and monitor production ML.', lastContacted: '2025-10-28' },
      { id: 'd3', company: 'GreenGrid Analytics', stage: 'diligence', description: 'AI optimization for distributed energy resources. Enabling smarter grid management and renewable integration.', lastContacted: '2025-11-01' },
      { id: 'd4', company: 'QuantaBio', stage: 'ioi', description: 'Computational biology platform accelerating preclinical R&D. Streamlining drug discovery pipelines.', lastContacted: '2025-10-18' },
      { id: 'd5', company: 'LedgerLens', stage: 'loi', description: 'AI-powered financial risk analytics for mid-market lenders. Real-time credit assessment and fraud detection.', lastContacted: '2025-10-30' },
      { id: 'd6', company: 'Cobalt Robotics', stage: 'outreach', description: 'Autonomous inspection and safety robots for industrial sites. Reducing workplace hazards and operational costs.', lastContacted: null },
      { id: 'd7', company: 'Harbor AI', stage: 'engaged', description: 'Behavioral anomaly detection for cloud-native environments. Advanced threat detection and security monitoring.', lastContacted: '2025-10-20' },
      { id: 'd8', company: 'ClarityCare', stage: 'diligence', description: 'AI triage assistant improving patient intake efficiency. Optimizing healthcare workflows and reducing wait times.', lastContacted: '2025-11-02' },
      { id: 'd9', company: 'BlueSky Vision', stage: 'outreach', description: 'Computer vision solutions for retail analytics. Enhancing customer experience through intelligent store insights.', lastContacted: null },
    ];
    const map = {};
    for (const d of seed) map[d.id] = d;
    return map;
  });

  const filteredDeals = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return dealsById;
    const next = {};
    for (const [id, d] of Object.entries(dealsById)) {
      const matchesName = d.company.toLowerCase().includes(q);
      const matchesStage = d.stage.toLowerCase().includes(q);
      if (matchesName || matchesStage) next[id] = d;
    }
    return next;
  }, [dealsById, query]);

  const listByStage = useMemo(() => {
    const groups = { outreach: [], engaged: [], diligence: [], ioi: [], loi: [] };
    for (const d of Object.values(filteredDeals)) groups[d.stage]?.push(d);
    return groups;
  }, [filteredDeals]);

  const handleDrop = (dealId, newStage) => {
    setDealsById((prev) => {
      const deal = prev[dealId];
      if (!deal || deal.stage === newStage) return prev;
      return { ...prev, [dealId]: { ...deal, stage: newStage } };
    });
  };

  const addCompany = () => {
    // placeholder add - appends a sample deal to Outreach
    const id = `d${Object.keys(dealsById).length + 1}`;
    setDealsById((prev) => ({
      ...prev,
      [id]: {
        id,
        company: 'NewCo, Inc.',
        stage: 'outreach',
        description: 'A new company added to the pipeline.',
        lastContacted: null,
      },
    }));
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <Header />
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-6">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">Deal Tracker</h1>
            <p className="text-gray-600 mt-1">Visualize your sourcing pipeline</p>
          </div>
          <div className="flex items-center gap-3 w-full sm:w-auto">
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by company or stage..."
              className="w-full sm:w-72 rounded-lg border-gray-300 focus:border-blue-500 focus:ring-blue-500 px-3 py-2"
            />
            <Button onClick={addCompany} variant="secondary">Add Company</Button>
          </div>
        </div>

        <div className="overflow-x-auto pb-4">
          <div className="flex gap-4 min-w-max">
            {STAGES.map((s) => (
              <Column key={s.id} stage={s} deals={listByStage[s.id] || []} onDropDeal={handleDrop} />
            ))}
          </div>
        </div>
      </main>
    </div>
  );
}

export default DealTracker;


