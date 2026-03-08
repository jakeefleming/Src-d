import { useEffect, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import Header from '../components/Header';
import { useDashboardStore } from '../stores/dashboardStore.js';
import { useTargetStore } from '../stores/targetStore.js';
import './Dashboard.css';

function Dashboard() {
  const navigate = useNavigate();
  const loading = useDashboardStore((state) => state.loading);
  const saving = useDashboardStore((state) => state.saving);
  const syncing = useDashboardStore((state) => state.syncing);
  const error = useDashboardStore((state) => state.error);
  const thesisDraft = useDashboardStore((state) => state.thesisDraft);
  const setThesisDraft = useDashboardStore((state) => state.setThesisDraft);
  const activeDeals = useDashboardStore((state) => state.activeDeals);
  const companiesReviewed = useDashboardStore((state) => state.companiesReviewed);
  const matchesFound = useDashboardStore((state) => state.matchesFound);
  const aiSuggestions = useDashboardStore((state) => state.aiSuggestions);
  const pipelineStages = useDashboardStore((state) => state.pipelineStages);
  const metadata = useDashboardStore((state) => state.metadata);
  const fetchDashboard = useDashboardStore((state) => state.fetchDashboard);
  const saveDashboard = useDashboardStore((state) => state.saveDashboard);
  const refreshSnapshot = useDashboardStore((state) => state.refreshSnapshot);
  const { targets, loadTargets } = useTargetStore();

  const fetchDashboardRef = useRef(fetchDashboard);
  const refreshSnapshotRef = useRef(refreshSnapshot);
  const loadTargetsRef = useRef(loadTargets);
  const lastTargetCountRef = useRef(null);

  useEffect(() => {
    fetchDashboardRef.current = fetchDashboard;
    refreshSnapshotRef.current = refreshSnapshot;
    loadTargetsRef.current = loadTargets;
  }, [fetchDashboard, refreshSnapshot, loadTargets]);

  // Initial load: fetch dashboard and targets
  useEffect(() => {
    const init = async () => {
      try {
        await Promise.all([
          fetchDashboardRef.current().catch(() => {}),
          loadTargetsRef.current().catch(() => {}),
        ]);
        // After loading, refresh snapshot to sync with current targets
        await refreshSnapshotRef.current().catch(() => {});
      } catch (err) {
        console.error('Failed to initialize dashboard:', err);
      }
    };
    init();
  }, []);

  // Auto-refresh when targets count actually changes (not on every render)
  useEffect(() => {
    // Skip on initial load (lastTargetCountRef is null)
    if (lastTargetCountRef.current === null) {
      lastTargetCountRef.current = targets.length;
      return;
    }

    // Only refresh if target count actually changed and we're not loading
    if (lastTargetCountRef.current !== targets.length && !loading) {
      lastTargetCountRef.current = targets.length;
      const timeoutId = setTimeout(() => {
        refreshSnapshotRef.current().catch(() => {});
      }, 1000); // Debounce by 1 second
      return () => clearTimeout(timeoutId);
    }
  }, [targets.length, loading]);

  const stageSummary = useMemo(() => {
    if (!Array.isArray(pipelineStages) || pipelineStages.length === 0) return [];
    // Hide LOI in the Quick Stats pipeline distribution
    return pipelineStages
      .filter((stage) => (stage.stage || '').toLowerCase() !== 'loi')
      .map((stage) => ({
        key: stage.stage || 'unknown',
        label: (stage.stage || '').toUpperCase() || 'UNKNOWN',
        count: stage.count ?? 0,
      }));
  }, [pipelineStages]);

  const lastSyncedDisplay = useMemo(() => {
    if (!metadata?.lastSyncedAt) return null;
    const parsed = new Date(metadata.lastSyncedAt);
    if (Number.isNaN(parsed.getTime())) return null;
    return parsed.toLocaleString();
  }, [metadata]);

  const hasSuggestions = Array.isArray(aiSuggestions) && aiSuggestions.length > 0;
  const busy = saving || syncing;

  const handleSave = async (event) => {
    event.preventDefault();
    try {
      await saveDashboard();
    } catch {
      // error state already handled in store
    }
  };

  const handleRefresh = async () => {
    try {
      // First reload targets to get latest data
      await loadTargets();
      // Then refresh snapshot which will compute stats from targets
      await refreshSnapshot();
    } catch {
      // error state already handled in store
    }
  };

  return (
    <div className="dashboard">
      <Header />
      <main className="dashboard-main">
        <div className="dashboard-container">
          <div className="dashboard-hero">
            <h1 className="dashboard-hero-title">Investment Thesis</h1>
            <p className="dashboard-hero-subtitle">
              Define your investment criteria and let AI help you find perfect matches
            </p>
            {(loading || busy) && (
              <p className="mt-4 text-sm text-gray-500">
                {busy ? 'Saving changes...' : 'Loading your dashboard...'}
              </p>
            )}
            {error && (
              <p className="mt-4 text-sm text-rose-500">
                {error}
              </p>
            )}
          </div>

          <div className="dashboard-content-grid">
            <div className="dashboard-card thesis-card">
              <div className="card-header">
                <h2 className="card-title">Your Thesis</h2>
                <p className="card-description">
                  Describe what you're looking for in your next investment
                </p>
              </div>
              <div className="card-body">
                <form onSubmit={handleSave} className="space-y-6">
                  <textarea
                    className="thesis-input"
                    placeholder="Example: Looking for B2B SaaS companies in the lower-middle market with $5M-$50M revenue, strong unit economics, and a defensible moat..."
                    rows="8"
                    value={thesisDraft}
                    onChange={(e) => setThesisDraft(e.target.value)}
                    disabled={busy}
                  />
                  <div className="flex flex-wrap justify-end gap-3">
                    <button
                      type="button"
                      className="btn bg-white text-emerald-600 border border-emerald-200 hover:bg-emerald-50"
                      onClick={handleRefresh}
                      disabled={loading || busy}
                    >
                      <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 4v6h6M20 20v-6h-6M4 10c0-3.314 2.686-6 6-6h3M20 14c0 3.314-2.686 6-6 6h-3" />
                      </svg>
                      Refresh Stats
                    </button>
                    <button
                      type="submit"
                      className="btn btn-save"
                      disabled={busy}
                    >
                      <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-3m-1 4l-3 3m0 0l-3-3m3 3V4" />
                      </svg>
                      {busy ? 'Saving...' : 'Save Thesis'}
                    </button>
                  </div>
                </form>
              </div>
            </div>

            <div className="dashboard-card ai-suggestions-card">
              <div className="card-header">
                <h2 className="card-title">AI Suggestions</h2>
                <p className="card-description">
                  Get intelligent recommendations
                </p>
              </div>
              <div className="card-body">
                {hasSuggestions ? (
                  <div className="space-y-6">
                    {aiSuggestions.map((suggestion, idx) => (
                      <article key={suggestion.title || idx} className="p-4 border border-gray-200 rounded-2xl bg-gradient-to-br from-slate-50 to-gray-50 shadow-sm">
                        <header className="flex items-start justify-between gap-3">
                          <h3 className="font-semibold text-gray-900">{suggestion.title}</h3>
                          {typeof suggestion.confidence === 'number' && (
                            <span className="px-2 py-1 text-xs font-semibold text-emerald-700 bg-emerald-100 rounded-full">
                              {(suggestion.confidence * 100).toFixed(0)}% match
                            </span>
                          )}
                        </header>
                        {suggestion.summary && (
                          <p className="mt-3 text-sm text-gray-600">
                            {suggestion.summary}
                          </p>
                        )}
                        {suggestion.link && (
                          <a
                            href={suggestion.link}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-3 inline-flex items-center text-sm font-medium text-emerald-600 hover:text-emerald-700"
                          >
                            View details
                            <svg className="w-4 h-4 ml-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M17 7l-10 10M8 7h9v9" />
                            </svg>
                          </a>
                        )}
                      </article>
                    ))}
                  </div>
                ) : (
                  <div className="ai-placeholder flex flex-col items-center pt-0 pb-8 -mt-6">
                    <button
                      onClick={() => navigate('/uploads')}
                      className="w-full mb-6 px-6 py-3 bg-gradient-to-r from-emerald-600 to-teal-600 text-white rounded-xl font-semibold hover:from-emerald-700 hover:to-teal-700 transition-all shadow-lg hover:shadow-xl transform hover:scale-[1.02] inline-flex items-center justify-center gap-2"
                    >
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
                      </svg>
                      Go to Uploads
                    </button>
                    <div className="ai-icon-wrapper mb-4">
                      <svg className="w-12 h-12 text-emerald-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
                      </svg>
                    </div>
                    <p className="text-gray-700 text-center font-semibold text-base mb-2">
                      Upload companies to get AI-powered matches
                    </p>
                    <p className="text-gray-500 text-center text-sm leading-relaxed">
                      Upload a CSV of companies to match them against your investment thesis and get intelligent recommendations
                    </p>
                  </div>
                )}
              </div>
            </div>

            <div className="dashboard-card stats-card">
              <div className="card-header">
                <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                  <div>
                    <h2 className="card-title">Quick Stats</h2>
                    {lastSyncedDisplay && (
                      <p className="text-xs text-white/80">
                        Last synced {lastSyncedDisplay}
                      </p>
                    )}
                  </div>
                </div>
              </div>
              <div className="card-body space-y-8">
                <div className="stats-grid">
                  <div className="stat-item">
                    <div className="stat-value">{activeDeals}</div>
                    <div className="stat-label">Active Deals</div>
                  </div>
                  <div className="stat-item">
                    <div className="stat-value">{companiesReviewed}</div>
                    <div className="stat-label">Companies Reviewed</div>
                  </div>
                  <div className="stat-item">
                    <div className="stat-value">{matchesFound}</div>
                    <div className="stat-label">Matches Found</div>
                  </div>
                </div>

                {stageSummary.length > 0 && (
                  <div>
                    <h3 className="text-sm font-semibold text-gray-600 uppercase tracking-wide mb-3">
                      Pipeline Stage Distribution
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      {stageSummary.map((stage) => (
                        <div
                          key={stage.key}
                          className="px-4 py-3 rounded-2xl bg-white border border-gray-100 shadow-sm flex items-center justify-between"
                        >
                          <span className="text-sm font-medium text-gray-600">{stage.label}</span>
                          <span className="text-lg font-semibold text-gray-900">{stage.count}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

export default Dashboard;
