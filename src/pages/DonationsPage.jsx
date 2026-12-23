import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  IndianRupee,
  Pencil,
  Plus,
  Search,
  Trash2,
  Users,
  XCircle,
} from 'lucide-react';
import DashboardLayout from '../components/DashboardLayout';
import Modal from '../components/Modal';
import { supabase } from '../lib/supabaseClient';
import { createDonor, listDonors } from '../services/donorService';
import {
  createDonation,
  deleteDonation,
  isItemDonationType,
  listDonations,
  updateDonation,
} from '../services/donationService';

const PAYMENT_TYPES = [
  'Test Mode UPI',
  'Razorpay UPI',
  'UPI QR',
  'UPI',
  'Cash',
  'Bank Transfer',
  'Item Donation',
];

const STATUS_BADGE = {
  success: 'border-ngo-200 bg-ngo-50 text-ngo-800',
  pending: 'border-amber-200 bg-amber-50 text-amber-800',
  failed: 'border-red-200 bg-red-50 text-red-700',
};

const todayStr = () => new Date().toISOString().slice(0, 10);

const EMPTY_FORM = {
  donorMode: 'existing',
  donor_id: '',
  newDonor: {
    full_name: '',
    email: '',
    phone: '',
    address: '',
  },
  amount: '',
  donation_type: 'UPI',
  purpose: '',
  payment_reference: '',
  payment_status: 'success',
  donation_date: todayStr(),
};

function exportDonationsCsv(rows) {
  const headers = [
    'Donation ID',
    'Donor Name',
    'Donor Email',
    'Donor Phone',
    'Amount (INR)',
    'Payment Type',
    'Purpose',
    'Transaction ID',
    'Razorpay Order ID',
    'Razorpay Payment ID',
    'Status',
    'Date',
    'Paid At',
  ];
  const escape = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
  const csvRows = rows.map((d) => [
    d.id,
    d.donors?.full_name || d.donor_name || 'Donor',
    d.donors?.email || d.donor_email || '',
    d.donors?.phone || d.donor_phone || '',
    d.amount,
    d.donation_type,
    d.purpose,
    d.transaction_id || d.razorpay_payment_id || d.payment_reference || '',
    d.razorpay_order_id || '',
    d.razorpay_payment_id || '',
    (d.payment_status || 'success').toUpperCase(),
    d.donation_date,
    d.paid_at || d.created_at || '',
  ]);
  const csv = [headers.map(escape).join(','), ...csvRows.map((r) => r.map(escape).join(','))].join(
    '\n'
  );
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `sevabridge-donations-${todayStr()}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

export default function DonationsPage() {
  const [donations, setDonations] = useState([]);
  const [donors, setDonors] = useState([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [monthFilter, setMonthFilter] = useState('');
  const [dateSort, setDateSort] = useState('desc');

  const [feedback, setFeedback] = useState({ type: '', message: '' });
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const [viewDonation, setViewDonation] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [donationRows, donorRows] = await Promise.all([listDonations(), listDonors()]);
      setDonations(donationRows);
      setDonors(donorRows);
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err?.message || 'Unable to load donations from Supabase.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Automatic real-time updates when Razorpay webhook or verification commits
  useEffect(() => {
    if (!supabase) return undefined;

    const channel = supabase
      .channel('admin-donations-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'donations' }, () => {
        loadData(true);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'donors' }, () => {
        loadData(true);
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [loadData]);

  const metrics = useMemo(() => {
    const successful = donations.filter((d) => (d.payment_status || 'success') === 'success');
    const pending = donations.filter((d) => d.payment_status === 'pending');
    const failed = donations.filter((d) => d.payment_status === 'failed');

    const totalVerifiedMonetary = successful
      .filter((d) => !isItemDonationType(d.donation_type))
      .reduce((sum, d) => sum + (Number(d.amount) || 0), 0);

    const itemCount = successful.filter((d) => isItemDonationType(d.donation_type)).length;

    return {
      totalVerifiedMonetary,
      totalDonors: donors.length,
      successCount: successful.length,
      pendingCount: pending.length,
      failedCount: failed.length,
      itemCount,
    };
  }, [donations, donors]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = donations.filter((d) => {
      const status = d.payment_status || 'success';
      const donorName = (d.donors?.full_name || d.donor_name || '').toLowerCase();
      const donorEmail = (d.donors?.email || d.donor_email || '').toLowerCase();
      const txId = (
        d.transaction_id ||
        d.razorpay_payment_id ||
        d.payment_reference ||
        ''
      ).toLowerCase();
      const orderId = (d.razorpay_order_id || '').toLowerCase();

      const matchesStatus = statusFilter === 'all' || status === statusFilter;
      const matchesType = typeFilter === 'all' || d.donation_type === typeFilter;
      const matchesMonth = !monthFilter || (d.donation_date || '').startsWith(monthFilter);
      const matchesSearch =
        !q ||
        donorName.includes(q) ||
        donorEmail.includes(q) ||
        d.purpose.toLowerCase().includes(q) ||
        txId.includes(q) ||
        orderId.includes(q);

      return matchesStatus && matchesType && matchesMonth && matchesSearch;
    });

    list.sort((a, b) => {
      const da = new Date(a.paid_at || a.donation_date || a.created_at).getTime();
      const db = new Date(b.paid_at || b.donation_date || b.created_at).getTime();
      return dateSort === 'asc' ? da - db : db - da;
    });

    return list;
  }, [donations, search, statusFilter, typeFilter, monthFilter, dateSort]);

  const openCreateModal = () => {
    setEditingItem(null);
    setForm({
      ...EMPTY_FORM,
      donorMode: donors.length > 0 ? 'existing' : 'new',
      donor_id: donors[0]?.id || '',
      donation_date: todayStr(),
    });
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (donation) => {
    setEditingItem(donation);
    setForm({
      ...EMPTY_FORM,
      donorMode: 'existing',
      donor_id: donation.donor_id || '',
      amount: donation.amount,
      donation_type: donation.donation_type,
      purpose: donation.purpose,
      payment_reference: donation.payment_reference || donation.transaction_id || '',
      payment_status: donation.payment_status || 'success',
      donation_date: donation.donation_date,
    });
    setFormError('');
    setModalOpen(true);
  };

  const validateForm = () => {
    if (form.donorMode === 'existing' && !form.donor_id && !editingItem?.donor_name) {
      return 'Please select an existing donor or switch to Register New Donor.';
    }

    if (form.donorMode === 'new') {
      if (form.newDonor.full_name.trim().length < 2)
        return 'New donor full name must be at least 2 characters.';
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.newDonor.email.trim()))
        return 'Please enter a valid email address for the new donor.';
      if (form.newDonor.phone.replace(/\D/g, '').length < 7)
        return 'New donor phone number must have at least 7 digits.';
    }

    const isItem = isItemDonationType(form.donation_type);
    if (!isItem && (!form.amount || Number(form.amount) <= 0)) {
      return 'Monetary donation amount (INR) must be greater than 0.';
    }

    if (
      ['UPI', 'Bank Transfer'].includes(form.donation_type) &&
      !form.payment_reference.trim()
    ) {
      return `Transaction reference is required for ${form.donation_type} payments.`;
    }

    if (!form.purpose.trim()) return 'Donation purpose is required.';
    if (!form.donation_date) return 'Donation date is required.';
    return '';
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const validationMsg = validateForm();
    if (validationMsg) {
      setFormError(validationMsg);
      return;
    }

    setSaving(true);
    setFormError('');
    try {
      let resolvedDonorId = form.donor_id || null;
      let resolvedDonorSnapshot = null;

      if (!editingItem && form.donorMode === 'new') {
        const createdDonor = await createDonor(form.newDonor);
        resolvedDonorId = createdDonor.id;
        resolvedDonorSnapshot = createdDonor;
      } else if (resolvedDonorId) {
        resolvedDonorSnapshot = donors.find((dn) => dn.id === resolvedDonorId) || null;
      }

      const payload = {
        donor_id: resolvedDonorId,
        donor_name: resolvedDonorSnapshot?.full_name || editingItem?.donor_name || '',
        donor_email: resolvedDonorSnapshot?.email || editingItem?.donor_email || '',
        donor_phone: resolvedDonorSnapshot?.phone || editingItem?.donor_phone || '',
        amount: isItemDonationType(form.donation_type) ? 0 : form.amount,
        donation_type: form.donation_type,
        purpose: form.purpose,
        payment_reference: form.payment_reference,
        transaction_id: form.payment_reference,
        payment_status: form.payment_status || 'success',
        donation_date: form.donation_date,
      };

      if (editingItem) {
        await updateDonation(editingItem.id, payload);
        setFeedback({ type: 'success', message: 'Donation record updated in Supabase.' });
      } else {
        await createDonation(payload);
        setFeedback({ type: 'success', message: 'New donation saved to Supabase.' });
      }

      setModalOpen(false);
      await loadData();
    } catch (err) {
      setFormError(err?.message || 'Failed to save donation.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteDonation(deleteTarget.id);
      setFeedback({ type: 'success', message: 'Donation record deleted from Supabase.' });
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      setFeedback({ type: 'error', message: err?.message || 'Failed to delete donation.' });
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const isItemSelected = isItemDonationType(form.donation_type);

  return (
    <DashboardLayout
      title="Donation & Payment Management"
      subtitle="Track Razorpay UPI payments, manual donations, status counts, and export CSV reports"
      actions={
        <>
          <button
            type="button"
            onClick={() => exportDonationsCsv(filtered)}
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:border-ngo-300 disabled:opacity-50"
          >
            <Download className="h-4 w-4" />
            Download CSV
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 rounded-xl bg-ngo-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-ngo-700"
          >
            <Plus className="h-4 w-4" />
            Add Manual Donation
          </button>
        </>
      }
    >
      {feedback.message && (
        <div
          className={`mb-4 flex items-start gap-2.5 rounded-xl border p-3.5 text-xs ${
            feedback.type === 'error'
              ? 'border-red-200 bg-red-50 text-red-800'
              : 'border-ngo-200 bg-ngo-50 text-ngo-900'
          }`}
        >
          {feedback.type === 'error' ? (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
          ) : (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-ngo-600" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}

      {/* Admin Donation Metrics */}
      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <div className="card-surface p-4 xl:col-span-2">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Total Verified Donations
              </p>
              <p className="mt-1.5 text-2xl font-extrabold text-ngo-700 tabular-nums">
                ₹{metrics.totalVerifiedMonetary.toLocaleString('en-IN')}
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                Verified successful monetary funds
              </p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-ngo-50 text-ngo-600">
              <IndianRupee className="h-5 w-5" />
            </div>
          </div>
        </div>

        <div className="card-surface p-4">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Total Donors
              </p>
              <p className="mt-1.5 text-2xl font-extrabold text-slate-900 tabular-nums">
                {metrics.totalDonors}
              </p>
            </div>
            <Users className="h-5 w-5 text-ngo-600" />
          </div>
        </div>

        <div className="card-surface p-4">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Successful
              </p>
              <p className="mt-1.5 text-2xl font-extrabold text-ngo-700 tabular-nums">
                {metrics.successCount}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                ({metrics.itemCount} item)
              </p>
            </div>
            <CheckCircle2 className="h-5 w-5 text-ngo-600" />
          </div>
        </div>

        <div className="card-surface p-4">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Pending
              </p>
              <p className="mt-1.5 text-2xl font-extrabold text-amber-700 tabular-nums">
                {metrics.pendingCount}
              </p>
            </div>
            <Clock className="h-5 w-5 text-amber-600" />
          </div>
        </div>

        <div className="card-surface p-4">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Failed
              </p>
              <p className="mt-1.5 text-2xl font-extrabold text-red-600 tabular-nums">
                {metrics.failedCount}
              </p>
            </div>
            <XCircle className="h-5 w-5 text-red-500" />
          </div>
        </div>
      </div>

      {/* Donation History Table with Search, Filters & Date Sorting */}
      <div className="card-surface p-5">
        <div className="flex flex-col justify-between gap-3 xl:flex-row xl:items-center">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative w-full sm:w-60">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search donor, tx ID, order ID..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-2 pl-9 pr-3 text-sm outline-none focus:border-ngo-500 focus:bg-white"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter by payment status"
              className="rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-sm outline-none focus:border-ngo-500"
            >
              <option value="all">All Statuses</option>
              <option value="success">Success</option>
              <option value="pending">Pending</option>
              <option value="failed">Failed</option>
            </select>

            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              aria-label="Filter by payment type"
              className="rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-sm outline-none focus:border-ngo-500"
            >
              <option value="all">All Payment Types</option>
              {PAYMENT_TYPES.map((pt) => (
                <option key={pt} value={pt}>
                  {pt}
                </option>
              ))}
            </select>

            <input
              type="month"
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
              aria-label="Filter by donation month"
              className="rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-sm outline-none focus:border-ngo-500"
            />

            <select
              value={dateSort}
              onChange={(e) => setDateSort(e.target.value)}
              aria-label="Sort by date"
              className="rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-sm outline-none focus:border-ngo-500"
            >
              <option value="desc">Date: Newest First</option>
              <option value="asc">Date: Oldest First</option>
            </select>
          </div>

          <span className="text-xs font-medium text-slate-500">
            Showing {filtered.length} of {donations.length} transaction(s)
          </span>
        </div>

        <div className="mt-5 overflow-x-auto">
          {loading ? (
            <p className="py-10 text-center text-sm text-slate-500">Loading donations...</p>
          ) : filtered.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-200 py-10 text-center text-xs text-slate-500">
              No donation records match your filters.
            </p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-xs uppercase text-slate-500">
                  <th className="py-3 pr-4">Donor Name</th>
                  <th className="py-3 pr-4">Amount (₹)</th>
                  <th className="py-3 pr-4">Transaction ID</th>
                  <th className="py-3 pr-4">Date</th>
                  <th className="py-3 pr-4">Type &amp; Purpose</th>
                  <th className="py-3 pr-4">Status</th>
                  <th className="py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((d) => {
                  const status = d.payment_status || 'success';
                  const txDisplay =
                    d.transaction_id || d.razorpay_payment_id || d.payment_reference || '—';
                  const donorDisplay = d.donors?.full_name || d.donor_name || 'Donor';

                  return (
                    <tr key={d.id} className="hover:bg-slate-50/70">
                      <td className="py-3 pr-4">
                        <p className="font-semibold text-slate-900">{donorDisplay}</p>
                        <p className="text-xs text-slate-500">
                          {d.donors?.email || d.donor_email || ''}
                        </p>
                      </td>
                      <td className="py-3 pr-4 font-bold text-ngo-700 tabular-nums">
                        {isItemDonationType(d.donation_type)
                          ? 'Item'
                          : `₹${Number(d.amount).toLocaleString('en-IN')}`}
                      </td>
                      <td className="py-3 pr-4 font-mono text-xs text-slate-600">
                        {txDisplay}
                      </td>
                      <td className="py-3 pr-4 text-xs text-slate-600">
                        {d.paid_at
                          ? new Date(d.paid_at).toLocaleString('en-IN', {
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })
                          : d.donation_date}
                      </td>
                      <td className="py-3 pr-4 text-xs">
                        <span className="font-medium text-slate-800">{d.donation_type}</span>
                        <p className="text-slate-500">{d.purpose}</p>
                      </td>
                      <td className="py-3 pr-4">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-bold capitalize ${
                            STATUS_BADGE[status] || STATUS_BADGE.pending
                          }`}
                        >
                          {status}
                        </span>
                      </td>
                      <td className="py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setViewDonation(d)}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                            title="View Details"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(d)}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-ngo-50 hover:text-ngo-700"
                            title="Edit"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(d)}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600"
                            title="Delete"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Add / Edit Donation Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingItem ? 'Edit Donation Record' : 'Add Manual Donation'}
        subtitle="Saves directly to Supabase public.donations"
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
              {formError}
            </div>
          )}

          {!editingItem && (
            <div className="flex rounded-xl bg-slate-100 p-1 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setForm((p) => ({ ...p, donorMode: 'existing' }))}
                className={`flex-1 rounded-lg py-2 transition-colors ${
                  form.donorMode === 'existing'
                    ? 'bg-white text-ngo-700 shadow-sm'
                    : 'text-slate-600'
                }`}
              >
                Select Existing Donor
              </button>
              <button
                type="button"
                onClick={() => setForm((p) => ({ ...p, donorMode: 'new' }))}
                className={`flex-1 rounded-lg py-2 transition-colors ${
                  form.donorMode === 'new'
                    ? 'bg-white text-ngo-700 shadow-sm'
                    : 'text-slate-600'
                }`}
              >
                Register New Donor
              </button>
            </div>
          )}

          {form.donorMode === 'existing' ? (
            <div>
              <label className="block text-xs font-semibold text-slate-700">Donor *</label>
              <select
                required={!editingItem?.donor_name}
                value={form.donor_id}
                onChange={(e) => setForm((p) => ({ ...p, donor_id: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-ngo-500"
              >
                <option value="">Select donor...</option>
                {donors.map((donor) => (
                  <option key={donor.id} value={donor.id}>
                    {donor.full_name} ({donor.email})
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="space-y-3 rounded-xl border border-ngo-200 bg-ngo-50/40 p-4">
              <p className="text-xs font-bold text-ngo-800">New Donor Registration</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <input
                  type="text"
                  required
                  value={form.newDonor.full_name}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      newDonor: { ...p.newDonor, full_name: e.target.value },
                    }))
                  }
                  placeholder="Donor Full Name *"
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-ngo-500"
                />
                <input
                  type="email"
                  required
                  value={form.newDonor.email}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      newDonor: { ...p.newDonor, email: e.target.value },
                    }))
                  }
                  placeholder="Donor Email *"
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-ngo-500"
                />
                <input
                  type="tel"
                  required
                  value={form.newDonor.phone}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      newDonor: { ...p.newDonor, phone: e.target.value },
                    }))
                  }
                  placeholder="Phone Number *"
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-ngo-500"
                />
                <input
                  type="text"
                  value={form.newDonor.address}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      newDonor: { ...p.newDonor, address: e.target.value },
                    }))
                  }
                  placeholder="Address (optional)"
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-ngo-500"
                />
              </div>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Payment Type *</label>
              <select
                value={form.donation_type}
                onChange={(e) => setForm((p) => ({ ...p, donation_type: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-ngo-500"
              >
                {PAYMENT_TYPES.map((pt) => (
                  <option key={pt} value={pt}>
                    {pt}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                {isItemSelected ? 'Amount (₹ — 0 for Item Donation)' : 'Donation Amount (₹ INR) *'}
              </label>
              <input
                type="number"
                min={isItemSelected ? '0' : '1'}
                step="0.01"
                disabled={isItemSelected}
                required={!isItemSelected}
                value={isItemSelected ? '0' : form.amount}
                onChange={(e) => setForm((p) => ({ ...p, amount: e.target.value }))}
                placeholder="2500"
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-ngo-500 disabled:bg-slate-100 disabled:text-slate-400"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">Purpose *</label>
            <input
              type="text"
              required
              value={form.purpose}
              onChange={(e) => setForm((p) => ({ ...p, purpose: e.target.value }))}
              placeholder="Community Relief Fund / Medical Camp"
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-ngo-500"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Transaction Ref
              </label>
              <input
                type="text"
                required={['UPI', 'Bank Transfer'].includes(form.donation_type)}
                value={form.payment_reference}
                onChange={(e) => setForm((p) => ({ ...p, payment_reference: e.target.value }))}
                placeholder="UTR / Ref #"
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-ngo-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Payment Status</label>
              <select
                value={form.payment_status}
                onChange={(e) => setForm((p) => ({ ...p, payment_status: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-ngo-500"
              >
                <option value="success">Success</option>
                <option value="pending">Pending</option>
                <option value="failed">Failed</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Donation Date *</label>
              <input
                type="date"
                required
                value={form.donation_date}
                onChange={(e) => setForm((p) => ({ ...p, donation_date: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-ngo-500"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-ngo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-ngo-700 disabled:opacity-60"
            >
              {saving ? 'Saving...' : editingItem ? 'Update Donation' : 'Save Donation'}
            </button>
          </div>
        </form>
      </Modal>

      {/* View Donation Details Modal */}
      <Modal
        open={Boolean(viewDonation)}
        onClose={() => setViewDonation(null)}
        title="Donation & Payment Details"
        subtitle="Full audit record from public.donations"
      >
        {viewDonation && (
          <div className="space-y-4 text-sm">
            <div className="flex items-center justify-between rounded-xl bg-ngo-50/70 p-4">
              <div>
                <p className="text-xs font-semibold text-ngo-800">{viewDonation.donation_type}</p>
                <p className="text-lg font-bold text-slate-900">
                  {isItemDonationType(viewDonation.donation_type)
                    ? 'In-Kind Item Donation'
                    : `₹${Number(viewDonation.amount).toLocaleString('en-IN')}`}
                </p>
              </div>
              <span
                className={`rounded-full border px-3 py-1 text-xs font-bold capitalize ${
                  STATUS_BADGE[viewDonation.payment_status || 'success']
                }`}
              >
                {viewDonation.payment_status || 'success'}
              </span>
            </div>

            <dl className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <dt className="text-slate-500">Donation ID</dt>
                <dd className="mt-0.5 break-all font-mono text-slate-800">{viewDonation.id}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Donor Name</dt>
                <dd className="mt-0.5 font-semibold text-slate-900">
                  {viewDonation.donors?.full_name || viewDonation.donor_name || 'Donor'}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Donor Email</dt>
                <dd className="mt-0.5 font-semibold text-slate-900">
                  {viewDonation.donors?.email || viewDonation.donor_email || '—'}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Donor Phone</dt>
                <dd className="mt-0.5 font-semibold text-slate-900">
                  {viewDonation.donors?.phone || viewDonation.donor_phone || '—'}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Transaction ID</dt>
                <dd className="mt-0.5 break-all font-mono font-semibold text-slate-900">
                  {viewDonation.transaction_id ||
                    viewDonation.razorpay_payment_id ||
                    viewDonation.payment_reference ||
                    '—'}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Razorpay Order ID</dt>
                <dd className="mt-0.5 break-all font-mono text-slate-700">
                  {viewDonation.razorpay_order_id || '—'}
                </dd>
              </div>
              <div className="col-span-2">
                <dt className="text-slate-500">Purpose</dt>
                <dd className="mt-0.5 font-semibold text-slate-900">{viewDonation.purpose}</dd>
              </div>
              {viewDonation.failure_reason && (
                <div className="col-span-2">
                  <dt className="text-red-600">Failure Reason</dt>
                  <dd className="mt-0.5 font-medium text-red-700">
                    {viewDonation.failure_reason}
                  </dd>
                </div>
              )}
            </dl>

            <div className="flex justify-end border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => setViewDonation(null)}
                className="rounded-xl bg-ngo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-ngo-700"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Confirm Donation Deletion"
        subtitle="This permanently removes the donation transaction."
        maxWidth="max-w-md"
      >
        {deleteTarget && (
          <div className="space-y-4">
            <p className="text-sm text-slate-600">
              Delete donation for <strong className="text-slate-900">{deleteTarget.purpose}</strong>{' '}
              ({deleteTarget.donation_type})?
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
              >
                {deleting ? 'Deleting...' : 'Yes, Delete'}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </DashboardLayout>
  );
}
