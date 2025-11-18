import { useEffect, useMemo, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import Header from '../components/Header';
import Button from '../components/Button';
import { usePortfolioStore } from '../stores/portfolioStore.js';

const COLORS = [
  '#2563eb', // blue-600
  '#10b981', // emerald-500
  '#06b6d4', // cyan-500
  '#f59e0b', // amber-500
  '#ef4444', // red-500
  '#8b5cf6', // violet-500
  '#14b8a6', // teal-500
  '#84cc16', // lime-500
  '#f97316', // orange-500
  '#22c55e', // green-500
  '#3b82f6', // blue-500
  '#a855f7', // purple-500
];

function polarToCartesian(cx, cy, r, angleDeg) {
  const angle = (angleDeg - 90) * Math.PI / 180;
  return { x: cx + r * Math.cos(angle), y: cy + r * Math.sin(angle) };
}

function arcPath(cx, cy, r, startAngle, endAngle) {
  // Avoid a full 360° arc which collapses to a point in SVG arc command
  if (Math.abs(endAngle - startAngle) >= 360) {
    endAngle = startAngle + 359.999;
  }
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArcFlag = endAngle - startAngle <= 180 ? 0 : 1;
  return [
    `M ${start.x} ${start.y}`,
    `A ${r} ${r} 0 ${largeArcFlag} 0 ${end.x} ${end.y}`,
    `L ${cx} ${cy}`,
    'Z',
  ].join(' ');
}

function SimplePieChart({ data, width = 400, height = 320, colors = [] }) {
  const total = data.reduce((s, d) => s + d.value, 0) || 1;
  const cx = width / 2;
  const cy = height / 2;
  const r = Math.min(cx, cy) - 20;

  let currentAngle = 0;
  const segments = data.map((d, i) => {
    const angle = (d.value / total) * 360;
    const start = currentAngle;
    const end = currentAngle + angle;
    currentAngle = end;
    return { ...d, start, end, color: colors[i % colors.length] };
  });

  return (
    <svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Asset distribution by industry">
      {segments.map((seg, i) => (
        <path
          key={i}
          d={arcPath(cx, cy, r, seg.start, seg.end)}
          fill={seg.color}
          className="transition-opacity"
        />
      ))}
    </svg>
  );
}

function slugify(name) {
  return (name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
}

function MetricCard({ label, value }) {
  return (
    <div className="bg-white rounded-xl shadow p-6">
      <div className="text-sm text-gray-500">{label}</div>
      <div className="mt-2 text-2xl font-bold text-gray-900">{value}</div>
    </div>
  );
}

function FundSummary({ totalValue, avgHoldYears, industryCount, onAddAsset }) {
  return (
    <div className="bg-white rounded-xl shadow p-6 h-full">
      <h3 className="text-lg font-semibold text-gray-900">Fund Summary</h3>
      <div className="mt-4 space-y-2 text-sm text-gray-700">
        <div className="flex justify-between"><span>Total Asset Value</span><span className="font-semibold">${totalValue.toLocaleString()}</span></div>
        <div className="flex justify-between"><span>Average Hold Period</span><span className="font-semibold">{avgHoldYears.toFixed(1)} yrs</span></div>
        <div className="flex justify-between"><span>Industries</span><span className="font-semibold">{industryCount}</span></div>
      </div>
      <div className="mt-6">
        <Button variant="secondary" onClick={onAddAsset}>Add Asset</Button>
      </div>
    </div>
  );
}

function Portfolio() {
  const [query, setQuery] = useState('');
  const { assets, loadAssets } = usePortfolioStore();
  const navigate = useNavigate();

  useEffect(() => {
    loadAssets();
  }, [loadAssets]);

  function handleAddAsset() {
    navigate('/portfolio/add');
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return assets;
    return assets.filter(a =>
      a.name.toLowerCase().includes(q) ||
      a.industry.toLowerCase().includes(q) ||
      a.stage.toLowerCase().includes(q)
    );
  }, [assets, query]);

  const totalFundSize = useMemo(() => assets.reduce((s, a) => s + (a.value || 0), 0), [assets]);
  const totalAssets = assets.length;
  const avgHoldYears = useMemo(() => {
    const now = new Date();
    const years = assets.map(a => (now - new Date(a.entryDate)) / (1000 * 60 * 60 * 24 * 365));
    return years.reduce((s, y) => s + y, 0) / years.length;
  }, [assets]);
  const industryCount = useMemo(() => new Set(assets.map(a => a.industry)).size, [assets]);

  const industryData = useMemo(() => {
    const map = {};
    for (const a of assets) {
      map[a.industry] = (map[a.industry] || 0) + (a.value || 0);
    }
    return Object.entries(map).map(([name, value]) => ({ name, value }));
  }, [assets]);

  return (
    <div className="min-h-screen bg-gray-50">
      <Header />
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">Portfolio Overview</h1>
            <p className="text-gray-600 mt-1">Summary of current fund and assets</p>
          </div>
        </div>

        {/* Metrics Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          <MetricCard label="Total Fund Size" value={`$${totalFundSize.toLocaleString()}`} />
          <MetricCard label="Total Assets" value={totalAssets} />
          <MetricCard label="Avg. Hold Period" value={`${avgHoldYears.toFixed(1)} yrs`} />
          <MetricCard label="Industry Count" value={industryCount} />
        </div>

        {/* Chart + Summary */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
          <div className="bg-white rounded-xl shadow p-6 lg:col-span-2">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Asset Distribution by Industry</h3>
            <div className="h-80">
              <SimplePieChart data={industryData} colors={COLORS} />
            </div>
            <div className="mt-4 flex flex-wrap gap-3">
              {industryData.map((item, i) => (
                <div key={item.name} className="flex items-center gap-2 text-sm text-gray-700">
                  <span
                    className="inline-block h-3 w-3 rounded"
                    style={{ backgroundColor: COLORS[i % COLORS.length] }}
                  />
                  <span>{item.name}</span>
                </div>
              ))}
            </div>
          </div>
          <FundSummary totalValue={totalFundSize} avgHoldYears={avgHoldYears} industryCount={industryCount} onAddAsset={handleAddAsset} />
        </div>

        {/* Assets Table */}
        <div className="bg-white rounded-xl shadow p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold text-gray-900">Assets</h3>
            <div className="w-full sm:w-72">
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by name, industry, or stage..."
                className="w-full rounded-lg border-gray-300 focus:border-blue-500 focus:ring-blue-500 px-3 py-2"
              />
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead>
                <tr className="text-left text-xs font-semibold text-gray-500">
                  <th className="py-2">Name</th>
                  <th className="py-2">Industry</th>
                  <th className="py-2">Entry Date</th>
                  <th className="py-2">Value</th>
                  <th className="py-2">Stage</th>
                  <th className="py-2">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 text-sm">
                {filtered.map((a) => (
                  <tr key={a._id || a.id} className="hover:bg-gray-50">
                    <td className="py-2 font-medium text-gray-900">
                      <Link to={`/company/${slugify(a.name)}`} className="hover:underline">
                        {a.name}
                      </Link>
                    </td>
                    <td className="py-2 text-gray-700">{a.industry}</td>
                    <td className="py-2 text-gray-700">{a.entryDate}</td>
                    <td className="py-2 text-gray-700">${(a.value || 0).toLocaleString()}</td>
                    <td className="py-2">
                      <span className="px-2 py-1 rounded-full text-xs bg-blue-100 text-blue-800">{a.stage}</span>
                    </td>
                    <td className="py-2">
                      <div className="flex items-center gap-2">
                        <Button variant="secondary" className="!px-2 !py-1" onClick={() => navigate(`/portfolio/${a._id || a.id}/edit`)}>Edit</Button>
                        <DeleteButton id={a._id || a.id} />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </main>
    </div>
  );
}

function DeleteButton({ id }) {
  const { deleteAsset } = usePortfolioStore();
  async function onClick() {
    const ok = window.confirm('Delete this asset? This cannot be undone.');
    if (!ok) return;
    await deleteAsset(id);
  }
  return (
    <Button variant="primary" className="!bg-red-600 !hover:bg-red-700 !px-2 !py-1" onClick={onClick}>Delete</Button>
  );
}

export default Portfolio;


