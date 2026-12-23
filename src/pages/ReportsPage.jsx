import { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, RefreshCw } from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import DashboardLayout from '../components/DashboardLayout';
import { fetchDashboardAndReportData } from '../services/reportsService';

const PIE_COLORS = ['#16a34a', '#22c55e', '#0f766e'];

function exportCsv(filename, headers, rows) {
  const escape = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
  const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join(
    '\n'
  );
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export default function ReportsPage() {
  const [data, setData] = useState({
    volunteers: [],
    donors: [],
    donations: [],
    inventory: [],
    distributions: [],
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetchDashboardAndReportData();
      setData(res);
    } catch (err) {
      setError(err?.message || 'Unable to load reports data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const monthlyDonations = useMemo(() => {
    const map = {};
    data.donations.forEach((d) => {
      const month = (d.donation_date || '').slice(0, 7) || 'Unknown';
      map[month] = (map[month] || 0) + (Number(d.amount) || 0);
    });
    return Object.entries(map)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, total]) => ({ month, total }));
  }, [data.donations]);

  const donationTypeBreakdown = useMemo(() => {
    const counts = {};
    data.donations.forEach((d) => {
      counts[d.donation_type] = (counts[d.donation_type] || 0) + 1;
    });
    return Object.entries(counts).map(([name, value]) => ({
      name: name.replace('_', ' '),
      value,
    }));
  }, [data.donations]);

  const distributionByCategory = useMemo(() => {
    const map = {};
    data.distributions.forEach((dist) => {
      const cat = dist.inventory?.category || 'Other';
      map[cat] = (map[cat] || 0) + (Number(dist.quantity_distributed) || 0);
    });
    return Object.entries(map).map(([category, units]) => ({ category, units }));
  }, [data.distributions]);

  const handleExportDonations = () => {
    exportCsv(
      'donations-report.csv',
      ['Date', 'Donor', 'Type', 'Purpose', 'Amount', 'Payment Reference'],
      data.donations.map((d) => [
        d.donation_date,
        d.donors?.full_name || '',
        d.donation_type,
        d.purpose,
        d.amount,
        d.payment_reference,
      ])
    );
  };

  const handleExportInventory = () => {
    exportCsv(
      'inventory-report.csv',
      ['Item Name', 'Category', 'Quantity', 'Unit', 'Condition', 'Updated At'],
      data.inventory.map((i) => [
        i.item_name,
        i.category,
        i.quantity,
        i.unit,
        i.condition,
        i.updated_at,
      ])
    );
  };

  return (
    <DashboardLayout
      title="Reports & Analytics"
      subtitle="Live charts and CSV exports computed directly from Supabase PostgreSQL"
      actions={
        <>
          <button
            type="button"
            onClick={handleExportDonations}
            disabled={data.donations.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:border-ngo-300 disabled:opacity-50"
          >
            <Download className="h-4 w-4" />
            Export Donations CSV
          </button>
          <button
            type="button"
            onClick={handleExportInventory}
            disabled={data.inventory.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:border-ngo-300 disabled:opacity-50"
          >
            <Download className="h-4 w-4" />
            Export Inventory CSV
          </button>
          <button
            type="button"
            onClick={loadReports}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl bg-ngo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-ngo-700"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </>
      }
    >
      {error && (
        <div className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-800">
          {error}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Monthly Donations Trend */}
        <div className="card-surface p-6 lg:col-span-8">
          <h2 className="text-base font-bold text-slate-900">Monthly Donation Trend (INR)</h2>
          <p className="text-xs text-slate-500">Aggregated by donation_date</p>

          <div className="mt-5 h-72">
            {monthlyDonations.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={monthlyDonations}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="month" tick={{ fill: '#475569', fontSize: 12 }} />
                  <YAxis tick={{ fill: '#475569', fontSize: 12 }} />
                  <Tooltip />
                  <Area
                    type="monotone"
                    dataKey="total"
                    name="Amount (INR)"
                    stroke="#16a34a"
                    fill="#bbf7d0"
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-slate-200 text-xs text-slate-500">
                No donation records available to plot yet.
              </div>
            )}
          </div>
        </div>

        {/* Donation Type Pie */}
        <div className="card-surface p-6 lg:col-span-4">
          <h2 className="text-base font-bold text-slate-900">Donations by Type</h2>
          <p className="text-xs text-slate-500">Count of monetary, recurring &amp; in-kind</p>

          <div className="mt-5 h-72">
            {donationTypeBreakdown.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={donationTypeBreakdown}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    outerRadius={88}
                    label
                  >
                    {donationTypeBreakdown.map((entry, idx) => (
                      <Cell key={entry.name} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-slate-200 text-xs text-slate-500">
                No donations recorded yet.
              </div>
            )}
          </div>
        </div>

        {/* Distributions by Category */}
        <div className="card-surface p-6 lg:col-span-12">
          <h2 className="text-base font-bold text-slate-900">
            Resources Distributed by Category
          </h2>
          <p className="text-xs text-slate-500">
            Total units dispatched across community recipients
          </p>

          <div className="mt-5 h-72">
            {distributionByCategory.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={distributionByCategory}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="category" tick={{ fill: '#475569', fontSize: 12 }} />
                  <YAxis tick={{ fill: '#475569', fontSize: 12 }} />
                  <Tooltip />
                  <Bar
                    dataKey="units"
                    name="Units Distributed"
                    fill="#15803d"
                    radius={[8, 8, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-slate-200 text-xs text-slate-500">
                No resource distribution records logged yet.
              </div>
            )}
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
