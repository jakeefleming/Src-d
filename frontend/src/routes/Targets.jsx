import { useEffect, useMemo, useState } from 'react';
import Header from '../components/Header';
import Button from '../components/Button';
import { useTargetStore } from '../stores/targetStore';
import { Link } from 'react-router-dom';

function Carousel({ items }) {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (!items || items.length === 0) return;
    const id = setInterval(() => {
      setIndex((prev) => (prev + 1) % items.length);
    }, 4000);
    return () => clearInterval(id);
  }, [items]);

  if (!items || items.length === 0) return null;

  const goTo = (i) => setIndex(i);
  const prev = () => setIndex((i) => (i - 1 + items.length) % items.length);
  const next = () => setIndex((i) => (i + 1) % items.length);

  const current = items[index];

  return (
    <div className="relative">
      <div className="relative bg-blue-50 rounded-xl shadow-md p-8 text-center transition-opacity duration-500">
        <h2 className="text-2xl font-semibold mb-2">{current.name}</h2>
        <p className="text-gray-600">{current.industry} • {current.location}</p>
        <span className="inline-block mt-3 bg-green-100 text-green-800 px-3 py-1 rounded-full text-sm font-medium">
          Fit Score: {current.score}%
        </span>
        {current.description && (
          <p className="mt-4 text-gray-700">{current.description}</p>
        )}
        {/* Placeholder image banner */}
        <div className="mt-6 h-32 md:h-40 w-full bg-gradient-to-r from-blue-200 to-purple-200 rounded-lg" />
      </div>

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
  const color = score >= 90 ? 'bg-green-100 text-green-800' : score >= 80 ? 'bg-yellow-100 text-yellow-800' : 'bg-gray-100 text-gray-800';
  return (
    <span className={`inline-block ${color} text-xs font-semibold px-2 py-1 rounded-full`}>Fit Score: {score}%</span>
  );
}

function Targets() {
  const { topTargets, loading, loadTopTargets, moveToPipeline } = useTargetStore();
  const [industry, setIndustry] = useState('All');
  const [geo, setGeo] = useState('All');
  const [sortBy, setSortBy] = useState('Fit Score');
  const [movingId, setMovingId] = useState(null);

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

  const featured = useMemo(() => topTargets.filter(c => c.featured).sort((a,b) => b.score - a.score).slice(0,3), [topTargets]);

  const industries = useMemo(() => ['All', ...Array.from(new Set(topTargets.map(c => c.industry).filter(Boolean)))], [topTargets]);
  const geos = useMemo(() => ['All', ...Array.from(new Set(topTargets.map(c => c.location).filter(Boolean)))], [topTargets]);

  const filtered = useMemo(() => {
    let list = [...topTargets];
    if (industry !== 'All') list = list.filter(c => c.industry === industry);
    if (geo !== 'All') list = list.filter(c => c.location === geo);
    if (sortBy === 'Fit Score') list.sort((a,b) => (b.score || 0) - (a.score || 0));
    else if (sortBy === 'Headcount') list.sort((a,b) => (b.headcount || 0) - (a.headcount || 0));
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
        </div>

        {/* Carousel */}
        {loading ? (
          <div className="h-48 bg-white rounded-xl shadow-md animate-pulse" />
        ) : (
          <Carousel items={featured} />
        )}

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
                <option>Headcount</option>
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
                <div key={company._id || company.id} className="bg-white shadow-md rounded-xl p-4 hover:shadow-lg transition transform hover:-translate-y-0.5 duration-500">
                  <h2 className="text-lg font-semibold">
                    <Link to={`/company/${(company.name || '').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/(^-|-$)/g,'')}`} className="hover:underline">
                      {company.name}
                    </Link>
                  </h2>
                  <p className="text-sm text-gray-500">{company.industry || 'Unspecified'}</p>
                  <div className="mt-2 text-sm text-gray-700">
                    <p>Headcount: {company.headcount || 'N/A'}</p>
                    <p>Location: {company.location || 'N/A'}</p>
                  </div>
                  <div className="mt-3 flex items-center justify-between">
                    <ScoreBadge score={company.score || 0} />
                    <div className="flex gap-2">
                      <Button 
                        variant="secondary"
                        onClick={() => handleMoveToPipeline(company._id || company.id)}
                        disabled={movingId === (company._id || company.id)}
                      >
                        {movingId === (company._id || company.id) ? 'Moving...' : 'Move to Pipeline'}
                      </Button>
                    </div>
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


