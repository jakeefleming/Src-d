import { useEffect, useMemo, useState } from 'react';
import Header from '../components/Header';
import Button from '../components/Button';
import { getFitScoreColors, getFitScoreDisplay } from '../utils/fitScoreColors.js';
import { useTargetStore } from '../stores/targetStore';
import { Link } from 'react-router-dom';
import { apiGetEbitdaPerEmployee } from '../lib/estimates.js';

function ebitdaCacheKey(industry, description) {
  const ind = (industry || '').trim().toLowerCase().slice(0, 100);
  const desc = (description || '').trim().slice(0, 300);
  return `${ind}|${desc}`;
}

function getScore(c) {
  const raw = c?.score ?? c?.scrapedData?.score ?? c?.scrapedData?.fit_score ?? 0;
  const num = typeof raw === 'number' ? raw : Number(raw);
  return Number.isFinite(num) ? Math.round(Math.max(0, Math.min(100, num))) : 0;
}

function getScoreForDisplay(c) {
  const raw = c?.score ?? c?.scrapedData?.score ?? c?.scrapedData?.fit_score;
  if (raw == null || raw === '') return null;
  const num = typeof raw === 'number' ? raw : Number(raw);
  return Number.isFinite(num) ? Math.round(Math.max(0, Math.min(100, num <= 1 ? num * 100 : num))) : null;
}

function Carousel({ items }) {
  const [index, setIndex] = useState(0);

  // Reset index if it's out of bounds when items change
  useEffect(() => {
    if (!items || items.length === 0) {
      setIndex(0);
      return;
    }
    setIndex((prevIndex) => {
      if (prevIndex >= items.length) {
        return 0;
      }
      return prevIndex;
    });
  }, [items]);

  useEffect(() => {
    if (!items || items.length === 0) return;
    const id = setInterval(() => {
      setIndex((prev) => (prev + 1) % items.length);
    }, 4000);
    return () => clearInterval(id);
  }, [items]);

  if (!items || items.length === 0) return null;

  const goTo = (i) => {
    if (i >= 0 && i < items.length) {
      setIndex(i);
    }
  };
  const prev = () => setIndex((i) => (i - 1 + items.length) % items.length);
  const next = () => setIndex((i) => (i + 1) % items.length);

  const current = items[index];
  
  // Safety check - if current is undefined, use first item
  if (!current) {
    if (items.length > 0) {
      setIndex(0);
      return null; // Will re-render with correct index
    }
    return null;
  }

  return (
    <div className="relative">
      <Link 
        to={`/company/${(current.name || '').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/(^-|-$)/g,'')}`}
        className="block relative bg-gradient-to-br from-blue-50 to-purple-50 rounded-xl shadow-md p-8 text-center transition-all duration-300 hover:shadow-lg hover:scale-[1.01]"
      >
        <h2 className="text-2xl font-semibold mb-2 text-gray-900">{current.name || 'Unknown'}</h2>
        <div className="flex items-center justify-center gap-2 flex-wrap mb-3">
          <span className="text-sm text-gray-600">{current.industry || 'N/A'}</span>
          <span className="text-gray-400">•</span>
          <span className="text-sm text-gray-600">{current.location || 'N/A'}</span>
        </div>
        {(() => {
          const s = getScoreForDisplay(current);
          const { text: textColor, border: borderColor, bg: bgColor } = getFitScoreColors(s);
          return (
            <span className={`inline-flex items-center justify-center min-w-[4rem] border-2 text-base font-bold px-4 py-2 rounded-lg mb-4 ${bgColor} ${textColor} ${borderColor}`}>
              Fit: {getFitScoreDisplay(s)}
            </span>
          );
        })()}
        {current.description && (
          <p className="mt-4 text-gray-700 text-sm leading-relaxed max-w-2xl mx-auto">{current.description}</p>
        )}
        <div className="mt-6 text-sm text-blue-600 font-medium">
          View Company Profile →
        </div>
      </Link>

      {/* Controls */}
      <button aria-label="Previous" onClick={prev} className="absolute left-2 top-1/2 -translate-y-1/2 bg-white/80 hover:bg-white text-gray-700 rounded-full p-2 shadow transition">
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 19l-7-7 7-7"/></svg>
      </button>
      <button aria-label="Next" onClick={next} className="absolute right-2 top-1/2 -translate-y-1/2 bg-white/80 hover:bg-white text-gray-700 rounded-full p-2 shadow transition">
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7"/></svg>
      </button>

      {/* Dots */}
      <div className="flex justify-center gap-2 mt-4">
        {items.map((_, i) => (
          <button key={i} onClick={() => goTo(i)} aria-label={`Go to slide ${i+1}`} className={`h-2.5 w-2.5 rounded-full transition ${i === index ? 'bg-blue-600' : 'bg-blue-200 hover:bg-blue-300'}`} />
        ))}
      </div>
    </div>
  );
}

function ScoreBadge({ score }) {
  const { text: textColor, border: borderColor, bg: bgColor } = getFitScoreColors(score);
  return (
    <span className={`inline-flex items-center gap-1 min-w-[4rem] justify-center text-sm font-bold px-3 py-1.5 rounded-lg border-2 ${bgColor} ${textColor} ${borderColor}`}>
      Fit: {getFitScoreDisplay(score)}
    </span>
  );
}

function Targets() {
  const { topTargets, loading, loadTopTargets, moveToPipeline, deleteTarget, rescoreTargets } = useTargetStore();
  const [industry, setIndustry] = useState('All');
  const [geo, setGeo] = useState('All');
  const [sortBy, setSortBy] = useState('Fit Score');
  const [movingId, setMovingId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [rescoring, setRescoring] = useState(false);
  
  // EBITDA per employee: manual default + AI-estimated per industry (map of cacheKey -> value)
  const [ebitdaPerEmployee, setEbitdaPerEmployee] = useState(() => {
    const saved = localStorage.getItem('ebitdaPerEmployee');
    return saved ? parseFloat(saved) : 200000;
  });
  const [ebitdaMap, setEbitdaMap] = useState({}); // industry|description -> value from API

  useEffect(() => {
    localStorage.setItem('ebitdaPerEmployee', ebitdaPerEmployee.toString());
  }, [ebitdaPerEmployee]);

  // Fetch AI-estimated EBITDA per employee for each unique industry/description in top targets
  useEffect(() => {
    if (!topTargets?.length) return;
    topTargets.forEach((company) => {
      const industry = company.industry || company.scrapedData?.industry || company.scrapedData?.sector || '';
      const description = company.description || company.scrapedData?.description || company.scrapedData?.summary || '';
      const key = ebitdaCacheKey(industry, description);
      apiGetEbitdaPerEmployee(industry, description).then((val) => {
        setEbitdaMap((prev) => (prev[key] === val ? prev : { ...prev, [key]: val }));
      });
    });
  }, [topTargets]);

  useEffect(() => {
    loadTopTargets().catch((error) => {
      console.error('Failed to load targets:', error);
    });
  }, [loadTopTargets]);

  const handleMoveToPipeline = async (targetId) => {
    setMovingId(targetId);
    try {
      await moveToPipeline(targetId);
    } catch (error) {
      console.error('Failed to move target to pipeline:', error);
      alert('Failed to move target to pipeline. Please try again.');
    } finally {
      setMovingId(null);
    }
  };

  const handleRescore = async () => {
    setRescoring(true);
    try {
      const result = await rescoreTargets();
      if (result?.accepted) {
        alert(result.message || 'Re-scoring started. Scores will update in a moment.');
      } else {
        alert(result?.updated != null ? `Updated ${result.updated} of ${result.total} target scores.` : (result?.message || 'Re-scored.'));
      }
    } catch (err) {
      alert(err.message || 'Re-score failed. Add a thesis in Dashboard first.');
    } finally {
      setRescoring(false);
    }
  };

  const handleDeleteTarget = async (targetId, name) => {
    const confirmed = confirm(`Delete ${name}? This removes the target from Top Targets and Deal Tracker.`);
    if (!confirmed) return;

    setDeletingId(targetId);
    try {
      await deleteTarget(targetId);
    } catch (error) {
      console.error('Failed to delete target:', error);
      alert('Failed to delete target. Please try again.');
    } finally {
      setDeletingId(null);
    }
  };

  const featured = useMemo(() => {
    return topTargets
      .filter(c => c && c.featured) // Filter out null/undefined and check featured
      .sort((a,b) => getScore(b) - getScore(a))
      .slice(0, 3);
  }, [topTargets]);

  const industries = useMemo(() => {
    const allIndustries = topTargets.map(c => 
      c.industry || c.scrapedData?.industry || c.scrapedData?.sector
    ).filter(Boolean);
    return ['All', ...Array.from(new Set(allIndustries))];
  }, [topTargets]);
  
  const geos = useMemo(() => {
    const allLocations = topTargets.map(c => 
      c.location || c.scrapedData?.location || c.scrapedData?.city
    ).filter(Boolean);
    return ['All', ...Array.from(new Set(allLocations))];
  }, [topTargets]);

      const filtered = useMemo(() => {
        let list = [...topTargets];
        if (industry !== 'All') list = list.filter(c => {
          const cIndustry = c.industry || c.scrapedData?.industry || c.scrapedData?.sector || '';
          return cIndustry === industry;
        });
        if (geo !== 'All') list = list.filter(c => {
          const cLocation = c.location || c.scrapedData?.location || c.scrapedData?.city || '';
          return cLocation === geo;
        });
        if (sortBy === 'Fit Score') {
          list.sort((a,b) => getScore(b) - getScore(a));
        } else if (sortBy === 'Industry') {
          list.sort((a,b) => {
            const aIndustry = (a.industry || a.scrapedData?.industry || a.scrapedData?.sector || '').toLowerCase();
            const bIndustry = (b.industry || b.scrapedData?.industry || b.scrapedData?.sector || '').toLowerCase();
            return aIndustry.localeCompare(bIndustry);
          });
        } else if (sortBy === 'Geography') {
          list.sort((a,b) => {
            const aLocation = (a.location || a.scrapedData?.location || a.scrapedData?.city || 'N/A').toLowerCase();
            const bLocation = (b.location || b.scrapedData?.location || b.scrapedData?.city || 'N/A').toLowerCase();
            // Put N/A at the bottom
            if (aLocation === 'n/a' && bLocation !== 'n/a') return 1;
            if (aLocation !== 'n/a' && bLocation === 'n/a') return -1;
            return aLocation.localeCompare(bLocation);
          });
        }
        return list;
      }, [topTargets, industry, geo, sortBy]);

  return (
    <div className="min-h-screen bg-gray-50">
      <Header />
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">Top Targets</h1>
            <p className="text-gray-600 mt-1">AI-identified firms that match your thesis</p>
          </div>
          {topTargets.length > 0 && (
            <Button variant="secondary" onClick={handleRescore} disabled={rescoring}>
              {rescoring ? 'Scoring...' : 'Re-score with Thesis'}
            </Button>
          )}
        </div>

        {/* Filters */}
        <div className="mt-8 bg-white rounded-xl shadow p-4 sm:p-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Industry</label>
              <select value={industry} onChange={(e)=>setIndustry(e.target.value)} className="w-full rounded-lg border-gray-300 focus:border-blue-500 focus:ring-blue-500">
                {industries.map((opt) => (
                  <option key={opt} value={opt}>{opt}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Geography</label>
              <select value={geo} onChange={(e)=>setGeo(e.target.value)} className="w-full rounded-lg border-gray-300 focus:border-blue-500 focus:ring-blue-500">
                {geos.map((opt) => (
                  <option key={opt} value={opt}>{opt}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Sort by</label>
              <select value={sortBy} onChange={(e)=>setSortBy(e.target.value)} className="w-full rounded-lg border-gray-300 focus:border-blue-500 focus:ring-blue-500">
                <option>Fit Score</option>
                <option>Industry</option>
                <option>Geography</option>
              </select>
            </div>
          </div>
        </div>

        {/* Grid */}
        <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {loading ? (
            Array.from({ length: 6 }).map((_,i) => (
              <div key={i} className="bg-white rounded-xl shadow-md p-4 h-40 animate-pulse" />
            ))
          ) : (
            filtered.length === 0 ? (
              <div className="col-span-full text-center py-12 text-gray-500">
                No targets found. Targets will appear here once they're identified by the AI.
              </div>
            ) : (
              filtered.map((company) => (
                <div key={company._id || company.id} className="bg-white shadow-md rounded-xl p-4 hover:shadow-lg transition transform hover:-translate-y-0.5 duration-500 relative group">
                  <button
                    onClick={() => handleDeleteTarget(company._id || company.id, company.name)}
                    disabled={deletingId === (company._id || company.id)}
                    className="absolute top-3 right-3 p-1.5 text-gray-400 hover:text-red-500 transition-colors opacity-0 group-hover:opacity-100 disabled:opacity-50 disabled:cursor-not-allowed"
                    aria-label="Delete target"
                    title="Delete target"
                  >
                    {deletingId === (company._id || company.id) ? (
                      <svg className="w-4 h-4 animate-spin" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                      </svg>
                    ) : (
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                      </svg>
                    )}
                  </button>
                  <h2 className="text-lg font-semibold pr-8">
                    <Link to={`/company/${(company.name || '').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/(^-|-$)/g,'')}`} className="hover:underline">
                      {company.name}
                    </Link>
                  </h2>
                  <p className="text-sm text-gray-500">
                    {company.industry || company.scrapedData?.industry || company.scrapedData?.sector || 'Uncategorized'}
                  </p>
                  <div className="mt-2 text-sm text-gray-700 space-y-1">
                    <p>Location: {company.location || company.scrapedData?.location || company.scrapedData?.city || 'N/A'}</p>
                    {(() => {
                      const headcount = company.headcount ?? company.scrapedData?.headcount ?? company.scrapedData?.employees ?? company.scrapedData?.estimated_num_employees;
                      const headcountNum = typeof headcount === 'number' ? headcount : (typeof headcount === 'string' && headcount.trim() ? parseInt(headcount.replace(/[^0-9]/g, ''), 10) : null);
<<<<<<< score_color
                      const employeesDisplay = headcountNum != null && headcountNum > 0 ? headcountNum.toLocaleString() : 'NA';
                      const ebitdaDisplay = headcountNum != null && headcountNum > 0 ? `$${(headcountNum * ebitdaPerEmployee / 1000000).toFixed(1)}M` : 'NA';
                      return (
                        <>
                          <p className="text-gray-600">
                            <span className="font-medium">Employees:</span> {employeesDisplay}
                          </p>
                          <p className="text-gray-900 font-semibold">
                            <span className="font-medium">Est. EBITDA:</span> {ebitdaDisplay}
                          </p>
                        </>
                      );
=======
                      if (headcountNum && headcountNum > 0) {
                        const key = ebitdaCacheKey(company.industry || company.scrapedData?.industry || company.scrapedData?.sector, company.description || company.scrapedData?.description || company.scrapedData?.summary);
                        const perEmp = ebitdaMap[key] ?? ebitdaPerEmployee;
                        const ebitda = headcountNum * perEmp;
                        return (
                          <>
                            <p className="text-gray-600">
                              <span className="font-medium">Employees:</span> {headcountNum.toLocaleString()}
                            </p>
                            <p className="text-gray-900 font-semibold">
                              <span className="font-medium">Est. EBITDA:</span> ${(ebitda / 1000000).toFixed(1)}M
                              {ebitdaMap[key] != null && <span className="text-xs font-normal text-gray-500 ml-1">(AI-est.)</span>}
                            </p>
                          </>
                        );
                      }
                      return null;
>>>>>>> main
                    })()}
                  </div>
                  <div className="mt-3 flex items-center justify-between">
                    <ScoreBadge score={getScoreForDisplay(company)} />
                    <Button 
                      variant="secondary"
                      className="text-sm"
                      onClick={() => handleMoveToPipeline(company._id || company.id)}
                      disabled={movingId === (company._id || company.id)}
                    >
                      {movingId === (company._id || company.id) ? 'Moving...' : 'Move to Pipeline'}
                    </Button>
                  </div>
                </div>
              ))
            )
          )}
        </div>

        
      </main>
    </div>
  );
}

export default Targets;


