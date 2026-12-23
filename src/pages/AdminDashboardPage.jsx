import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  Boxes,
  CalendarDays,
  IndianRupee,
  Receipt,
  RefreshCw,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import DashboardLayout from '../components/DashboardLayout';
import ImpactStatCard from '../components/ImpactStatCard';
import { supabase } from '../lib/supabaseClient';
import { fetchDashboardAndReportData } from '../services/reportsService';

const PIE_COLORS = ['#16a34a', '#22c55e', '#0f766e'];

function formatMonthLabel(ym) {
  if (!ym || !/^\d{4}-\d{2}$/.test(ym)) return ym || 'Unknown';
  const [year, month] = ym.split('-');
  const date = new Date(Number(year), Number(month) - 1, 1);
  return date.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
}

function formatDate(value) {
  if (!value) return '—';
  return new Date(value).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export default function AdminDashboardPage() {
  const [data, setData] = useState({
    profiles: [],
    volunteers: [],
    donors: [],
    donations: [],
    inventory: [],
    distributions: [],
    summary: {
      total_volunteers: 0,
      total_donors: 0,
      total_monetary_donations: 0,
      total_available_items: 0,
      total_donation_transactions: 0,
      total_registered_users: 0,
    },
  });
  const [loading, setLoading] = useState(true);
  const [realtimeLive, setRealtimeLive] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState(null);
  const [error, setError] = useState('');

  const loadData = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError('');
    try {
      const result = await fetchDashboardAndReportData();
      setData(result);
      setLastSyncedAt(new Date());
    } catch (err) {
      setError(err?.message || 'Failed to load dashboard data from Supabase.');
    } finally {
      setLoading(false);
    }
  }, []);

  // Initial fetch + automatic refresh on window focus and custom DB update events
  useEffect(() => {
    loadData();

    const handleSync = () => loadData(true);
    window.addEventListener('focus', handleSync);
    window.addEventListener('ngo:db-updated', handleSync);
    return () => {
      window.removeEventListener('focus', handleSync);
      window.removeEventListener('ngo:db-updated', handleSync);
    };
  }, [loadData]);

  // Supabase Realtime subscription across all 6 tables for automatic live updates
  useEffect(() => {
    if (!supabase) return undefined;

    const tables = [
      'profiles',
      'volunteers',
      'donors',
      'donations',
      'inventory',
      'resource_distributions',
    ];

    let channel = supabase.channel('admin-dashboard-realtime');
    tables.forEach((table) => {
      channel = channel.on(
        'postgres_changes',
        { event: '*', schema: 'public', table },
        () => {
          loadData(true);
        }
      );
    });

    channel.subscribe((status) => {
      setRealtimeLive(status === 'SUBSCRIBED');
    });

    return () => {
      supabase.removeChannel(channel);
    };
  }, [loadData]);

  const { summary } = data;

  const verifiedDonations = useMemo(
    () => data.donations.filter((d) => (d.payment_status || 'success') === 'success'),
    [data.donations]
  );

  // 1. Monthly Donation Bar Chart data (verified successful donations only)
  const monthlyDonationChart = useMemo(() => {
    const grouped = {};
    verifiedDonations.forEach((d) => {
      const ym = (d.donation_date || d.created_at || '').slice(0, 7);
      if (!ym) return;
      grouped[ym] = (grouped[ym] || 0) + (Number(d.amount) || 0);
    });
    return Object.entries(grouped)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([ym, total]) => ({
        month: formatMonthLabel(ym),
        total,
      }));
  }, [verifiedDonations]);

  // 2. Donation Type Pie Chart data
  const donationTypePieData = useMemo(() => {
    const counts = {};
    verifiedDonations.forEach((d) => {
      const label = (d.donation_type || 'other').replace('_', ' ');
      counts[label] = (counts[label] || 0) + 1;
    });
    return Object.entries(counts).map(([name, value]) => ({
      name: name.replace(/\b\w/g, (c) => c.toUpperCase()),
      value,
    }));
  }, [verifiedDonations]);

  // 3, 4, 5, 6, 7 sliced / filtered records
  const recentDonations = useMemo(() => data.donations.slice(0, 5), [data.donations]);
  const recentVolunteers = useMemo(() => data.volunteers.slice(0, 5), [data.volunteers]);
  const recentDonors = useMemo(() => data.donors.slice(0, 5), [data.donors]);
  const availableInventory = useMemo(
    () => data.inventory.filter((item) => Number(item.quantity) > 0),
    [data.inventory]
  );
  const lowStockItems = useMemo(
    () => data.inventory.filter((item) => Number(item.quantity) <= 10),
    [data.inventory]
  );

  // 8. Monthly Activity Summary (current month + month-by-month breakdown from real records)
  const monthlyActivity = useMemo(() => {
    const currentMonthKey = new Date().toISOString().slice(0, 7);
    const monthsMap = {};

    const ensureMonth = (ym) => {
      if (!ym) return null;
      if (!monthsMap[ym]) {
        monthsMap[ym] = {
          ym,
          label: formatMonthLabel(ym),
          donationsCount: 0,
          donationsTotal: 0,
          newVolunteers: 0,
          newDonors: 0,
          distributionsCount: 0,
          unitsDistributed: 0,
        };
      }
      return monthsMap[ym];
    };

    ensureMonth(currentMonthKey);

    verifiedDonations.forEach((d) => {
      const bucket = ensureMonth((d.donation_date || d.created_at || '').slice(0, 7));
      if (bucket) {
        bucket.donationsCount += 1;
        bucket.donationsTotal += Number(d.amount) || 0;
      }
    });

    data.volunteers.forEach((v) => {
      const bucket = ensureMonth((v.created_at || '').slice(0, 7));
      if (bucket) bucket.newVolunteers += 1;
    });

    data.donors.forEach((d) => {
      const bucket = ensureMonth((d.created_at || '').slice(0, 7));
      if (bucket) bucket.newDonors += 1;
    });

    data.distributions.forEach((dist) => {
      const bucket = ensureMonth((dist.distribution_date || dist.created_at || '').slice(0, 7));
      if (bucket) {
        bucket.distributionsCount += 1;
        bucket.unitsDistributed += Number(dist.quantity_distributed) || 0;
      }
    });

    const sorted = Object.values(monthsMap).sort((a, b) => b.ym.localeCompare(a.ym));
    return {
      currentMonth: monthsMap[currentMonthKey],
      recentMonths: sorted.slice(0, 6),
    };
  }, [verifiedDonations, data.volunteers, data.donors, data.distributions]);

  return (
    <DashboardLayout
      title="Admin Dashboard"
      subtitle="Live NGO metrics, real-time inventory alerts, and monthly activity powered by Supabase"
      actions={
        <div className="flex flex-wrap items-center gap-2.5">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${
              realtimeLive
                ? 'border-ngo-200 bg-ngo-50 text-ngo-800'
                : 'border-slate-200 bg-white text-slate-600'
            }`}
          >
            <Activity className="h-3.5 w-3.5" />
            {realtimeLive ? 'Realtime Sync On' : 'Manual Sync'}
          </span>
          {lastSyncedAt && (
            <span className="hidden text-xs text-slate-500 sm:inline">
              Synced {lastSyncedAt.toLocaleTimeString()}
            </span>
          )}
          <button
            type="button"
            onClick={() => loadData(false)}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:border-ngo-300 hover:bg-ngo-50 disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      }
    >
      {error && (
        <div className="mb-6 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {error}
        </div>
      )}

      {/* 6 Required Statistic Cards */}
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        <ImpactStatCard
          icon={UserCheck}
          label="Total Volunteers"
          value={summary.total_volunteers}
          helperText="Count of volunteer records in public.volunteers"
          loading={loading}
        />
        <ImpactStatCard
          icon={Users}
          label="Total Donors"
          value={summary.total_donors}
          helperText="Count of donor records in public.donors"
          loading={loading}
        />
        <ImpactStatCard
          icon={IndianRupee}
          label="Total Monetary Donations (₹)"
          value={`₹${Number(summary.total_monetary_donations || 0).toLocaleString('en-IN')}`}
          helperText="Sum of monetary donation amounts"
          loading={loading}
        />
        <ImpactStatCard
          icon={Boxes}
          label="Total Available Items"
          value={summary.total_available_items}
          helperText="Sum of remaining inventory quantities"
          loading={loading}
        />
        <ImpactStatCard
          icon={Receipt}
          label="Total Donation Transactions"
          value={summary.total_donation_transactions}
          helperText="Count of all donation records"
          loading={loading}
        />
        <ImpactStatCard
          icon={UserPlus}
          label="Total Registered Users"
          value={summary.total_registered_users}
          helperText="Count of registered user profiles"
          loading={loading}
        />
      </div>

      {/* Section 1 & 2: Monthly Donation Bar Chart + Donation Type Pie Chart */}
      <div className="mt-6 grid gap-6 lg:grid-cols-12">
        <div className="card-surface p-6 lg:col-span-7">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">1. Monthly Donation Bar Chart</h2>
              <p className="text-xs text-slate-500">Total donation amounts (₹) grouped by month</p>
            </div>
            <Link
              to="/admin/donations"
              className="text-xs font-semibold text-ngo-700 hover:underline"
            >
              Manage Donations
            </Link>
          </div>

          <div className="mt-5 h-72">
            {monthlyDonationChart.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthlyDonationChart}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="month" tick={{ fill: '#475569', fontSize: 12 }} />
                  <YAxis tick={{ fill: '#475569', fontSize: 12 }} />
                  <Tooltip formatter={(val) => `₹${Number(val).toLocaleString('en-IN')}`} />
                  <Bar
                    dataKey="total"
                    name="Donations (₹)"
                    fill="#16a34a"
                    radius={[8, 8, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-slate-200 text-xs text-slate-500">
                No donation transactions recorded in Supabase yet.
              </div>
            )}
          </div>
        </div>

        <div className="card-surface p-6 lg:col-span-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">2. Donation Type Pie Chart</h2>
              <p className="text-xs text-slate-500">Breakdown of monetary, recurring &amp; in-kind</p>
            </div>
            <Link
              to="/admin/reports"
              className="text-xs font-semibold text-ngo-700 hover:underline"
            >
              Full Reports
            </Link>
          </div>

          <div className="mt-5 h-72">
            {donationTypePieData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={donationTypePieData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="48%"
                    innerRadius={48}
                    outerRadius={84}
                    paddingAngle={3}
                  >
                    {donationTypePieData.map((entry, idx) => (
                      <Cell key={entry.name} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend verticalAlign="bottom" height={32} />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-slate-200 text-xs text-slate-500">
                No donation records available to chart yet.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Section 3: Recent Donations Table */}
      <div className="card-surface mt-6 p-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">3. Recent Donations Table</h2>
            <p className="text-xs text-slate-500">Latest records from public.donations</p>
          </div>
          <Link to="/admin/donations" className="text-xs font-semibold text-ngo-700 hover:underline">
            View All Donations
          </Link>
        </div>

        <div className="mt-4 overflow-x-auto">
          {recentDonations.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
              No donations recorded yet.
            </p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-xs uppercase text-slate-500">
                  <th className="py-2.5 pr-4">Date</th>
                  <th className="py-2.5 pr-4">Donor</th>
                  <th className="py-2.5 pr-4">Purpose</th>
                  <th className="py-2.5 pr-4">Type</th>
                  <th className="py-2.5 pr-4">Reference</th>
                  <th className="py-2.5 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentDonations.map((d) => (
                  <tr key={d.id} className="hover:bg-slate-50/70">
                    <td className="py-3 pr-4 text-xs text-slate-600">{d.donation_date}</td>
                    <td className="py-3 pr-4 font-semibold text-slate-900">
                      {d.donors?.full_name || d.donor_name || 'Donor'}
                    </td>
                    <td className="py-3 pr-4 text-slate-700">{d.purpose}</td>
                    <td className="py-3 pr-4">
                      <span className="rounded-full bg-ngo-50 px-2.5 py-0.5 text-xs font-medium capitalize text-ngo-800">
                        {d.donation_type.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="py-3 pr-4 text-xs text-slate-500">
                      {d.transaction_id || d.razorpay_payment_id || d.payment_reference || '—'}
                    </td>
                    <td className="py-3 text-right font-bold text-ngo-700 tabular-nums">
                      ₹{Number(d.amount).toLocaleString('en-IN')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Section 4 & 5: Recent Volunteer Registrations + Recent Donor Details */}
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <div className="card-surface p-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                4. Recent Volunteer Registrations
              </h2>
              <p className="text-xs text-slate-500">Latest rows from public.volunteers</p>
            </div>
            <Link
              to="/admin/volunteers"
              className="text-xs font-semibold text-ngo-700 hover:underline"
            >
              Manage Volunteers
            </Link>
          </div>

          <div className="mt-4 overflow-x-auto">
            {recentVolunteers.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
                No volunteer registrations yet.
              </p>
            ) : (
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-xs uppercase text-slate-500">
                    <th className="py-2.5 pr-3">Name</th>
                    <th className="py-2.5 pr-3">Phone</th>
                    <th className="py-2.5 pr-3">Skills</th>
                    <th className="py-2.5 text-right">Joined</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {recentVolunteers.map((v) => (
                    <tr key={v.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 pr-3">
                        <p className="font-semibold text-slate-900">{v.full_name}</p>
                        <p className="text-xs text-slate-500">{v.email}</p>
                      </td>
                      <td className="py-2.5 pr-3 text-xs text-slate-600">{v.phone}</td>
                      <td className="py-2.5 pr-3 text-xs text-slate-600">{v.skills || '—'}</td>
                      <td className="py-2.5 text-right text-xs text-slate-500">
                        {formatDate(v.created_at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        <div className="card-surface p-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">5. Recent Donor Details</h2>
              <p className="text-xs text-slate-500">Latest rows from public.donors</p>
            </div>
            <Link to="/admin/donors" className="text-xs font-semibold text-ngo-700 hover:underline">
              Manage Donors
            </Link>
          </div>

          <div className="mt-4 overflow-x-auto">
            {recentDonors.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
                No donor details recorded yet.
              </p>
            ) : (
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-xs uppercase text-slate-500">
                    <th className="py-2.5 pr-3">Donor</th>
                    <th className="py-2.5 pr-3">Phone</th>
                    <th className="py-2.5 pr-3">Address</th>
                    <th className="py-2.5 text-right">Added</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {recentDonors.map((d) => (
                    <tr key={d.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 pr-3">
                        <p className="font-semibold text-slate-900">{d.full_name}</p>
                        <p className="text-xs text-slate-500">{d.email}</p>
                      </td>
                      <td className="py-2.5 pr-3 text-xs text-slate-600">{d.phone}</td>
                      <td className="py-2.5 pr-3 text-xs text-slate-600">{d.address || '—'}</td>
                      <td className="py-2.5 text-right text-xs text-slate-500">
                        {formatDate(d.created_at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>

      {/* Section 6 & 7: Available Inventory Table + Low Stock Alerts */}
      <div className="mt-6 grid gap-6 lg:grid-cols-12">
        <div className="card-surface p-6 lg:col-span-7">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">6. Available Inventory Table</h2>
              <p className="text-xs text-slate-500">In-stock items ready for distribution</p>
            </div>
            <Link
              to="/admin/inventory"
              className="text-xs font-semibold text-ngo-700 hover:underline"
            >
              Manage Inventory
            </Link>
          </div>

          <div className="mt-4 overflow-x-auto">
            {availableInventory.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
                No available inventory items in stock right now.
              </p>
            ) : (
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-xs uppercase text-slate-500">
                    <th className="py-2.5 pr-3">Item Name</th>
                    <th className="py-2.5 pr-3">Category</th>
                    <th className="py-2.5 pr-3">Condition</th>
                    <th className="py-2.5 text-right">Available</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {availableInventory.slice(0, 6).map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 pr-3 font-semibold text-slate-900">{item.item_name}</td>
                      <td className="py-2.5 pr-3 text-xs text-slate-600">{item.category}</td>
                      <td className="py-2.5 pr-3 text-xs capitalize text-slate-600">
                        {item.condition.replace('_', ' ')}
                      </td>
                      <td className="py-2.5 text-right font-bold text-ngo-700 tabular-nums">
                        {item.quantity} {item.unit}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        <div className="card-surface p-6 lg:col-span-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-600" />
              <h2 className="text-base font-bold text-slate-900">7. Low Stock Alerts (&le; 10)</h2>
            </div>
            <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
              {lowStockItems.length} alert(s)
            </span>
          </div>

          <div className="mt-4 space-y-2.5">
            {lowStockItems.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
                {data.inventory.length === 0
                  ? 'No inventory records found.'
                  : 'All inventory items are adequately stocked.'}
              </div>
            ) : (
              lowStockItems.slice(0, 6).map((item) => (
                <div
                  key={item.id}
                  className={`flex items-center justify-between rounded-xl border px-4 py-3 ${
                    item.quantity === 0
                      ? 'border-red-200 bg-red-50/70'
                      : 'border-amber-200/80 bg-amber-50/60'
                  }`}
                >
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{item.item_name}</p>
                    <p className="text-xs text-slate-500">
                      {item.category} &bull;{' '}
                      {item.quantity === 0 ? 'Out of Stock' : 'Low Stock'}
                    </p>
                  </div>
                  <span
                    className={`text-xs font-bold tabular-nums ${
                      item.quantity === 0 ? 'text-red-700' : 'text-amber-800'
                    }`}
                  >
                    {item.quantity} {item.unit}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Section 8: Monthly Activity Summary */}
      <div className="card-surface mt-6 p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <CalendarDays className="h-5 w-5 text-ngo-600" />
            <div>
              <h2 className="text-base font-bold text-slate-900">8. Monthly Activity Summary</h2>
              <p className="text-xs text-slate-500">
                Live monthly rollup across donations, volunteers, donors &amp; distributions
              </p>
            </div>
          </div>
          <span className="rounded-lg bg-ngo-50 px-3 py-1 text-xs font-semibold text-ngo-800">
            Current Month: {monthlyActivity.currentMonth?.label}
          </span>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-100 bg-slate-50 p-4">
            <p className="text-xs font-medium text-slate-500">This Month&apos;s Donations</p>
            <p className="mt-1 text-xl font-bold text-slate-900 tabular-nums">
              ₹
              {Number(monthlyActivity.currentMonth?.donationsTotal || 0).toLocaleString('en-IN')}
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              {monthlyActivity.currentMonth?.donationsCount || 0} transaction(s)
            </p>
          </div>
          <div className="rounded-xl border border-slate-100 bg-slate-50 p-4">
            <p className="text-xs font-medium text-slate-500">New Volunteers (Month)</p>
            <p className="mt-1 text-xl font-bold text-slate-900 tabular-nums">
              {monthlyActivity.currentMonth?.newVolunteers || 0}
            </p>
            <p className="mt-0.5 text-xs text-slate-500">Registered this month</p>
          </div>
          <div className="rounded-xl border border-slate-100 bg-slate-50 p-4">
            <p className="text-xs font-medium text-slate-500">New Donors (Month)</p>
            <p className="mt-1 text-xl font-bold text-slate-900 tabular-nums">
              {monthlyActivity.currentMonth?.newDonors || 0}
            </p>
            <p className="mt-0.5 text-xs text-slate-500">Added this month</p>
          </div>
          <div className="rounded-xl border border-slate-100 bg-slate-50 p-4">
            <p className="text-xs font-medium text-slate-500">Resources Distributed (Month)</p>
            <p className="mt-1 text-xl font-bold text-slate-900 tabular-nums">
              {monthlyActivity.currentMonth?.unitsDistributed || 0} units
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              {monthlyActivity.currentMonth?.distributionsCount || 0} dispatch(es)
            </p>
          </div>
        </div>

        <div className="mt-5 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-xs uppercase text-slate-500">
                <th className="py-2.5 pr-4">Month</th>
                <th className="py-2.5 pr-4">Donations</th>
                <th className="py-2.5 pr-4">Donation Amount</th>
                <th className="py-2.5 pr-4">New Volunteers</th>
                <th className="py-2.5 pr-4">New Donors</th>
                <th className="py-2.5 text-right">Units Distributed</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {monthlyActivity.recentMonths.map((row) => (
                <tr key={row.ym} className="hover:bg-slate-50/70">
                  <td className="py-2.5 pr-4 font-semibold text-slate-900">{row.label}</td>
                  <td className="py-2.5 pr-4 tabular-nums text-slate-600">{row.donationsCount}</td>
                  <td className="py-2.5 pr-4 font-semibold text-ngo-700 tabular-nums">
                    ₹{Number(row.donationsTotal).toLocaleString('en-IN')}
                  </td>
                  <td className="py-2.5 pr-4 tabular-nums text-slate-600">{row.newVolunteers}</td>
                  <td className="py-2.5 pr-4 tabular-nums text-slate-600">{row.newDonors}</td>
                  <td className="py-2.5 text-right tabular-nums text-slate-700">
                    {row.unitsDistributed} ({row.distributionsCount})
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </DashboardLayout>
  );
}
