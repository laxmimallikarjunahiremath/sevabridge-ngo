import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import DashboardLayout from '../components/DashboardLayout';
import Modal from '../components/Modal';
import {
  createDonor,
  deleteDonor,
  getDonorDonationHistory,
  listDonors,
  updateDonor,
} from '../services/donorService';
import { isItemDonationType } from '../services/donationService';

const EMPTY_FORM = {
  full_name: '',
  email: '',
  phone: '',
  address: '',
};

export default function DonorsPage() {
  const [donors, setDonors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  const [feedback, setFeedback] = useState({ type: '', message: '' });
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const [viewDonor, setViewDonor] = useState(null);
  const [donorHistory, setDonorHistory] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadDonors = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await listDonors();
      setDonors(rows);
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err?.message || 'Unable to load donors from Supabase.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDonors();
  }, [loadDonors]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return donors;
    return donors.filter(
      (d) =>
        d.full_name.toLowerCase().includes(q) ||
        d.email.toLowerCase().includes(q) ||
        d.phone.toLowerCase().includes(q) ||
        (d.address || '').toLowerCase().includes(q)
    );
  }, [donors, search]);

  const openCreateModal = () => {
    setEditingItem(null);
    setForm(EMPTY_FORM);
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (donor) => {
    setEditingItem(donor);
    setForm({
      full_name: donor.full_name,
      email: donor.email,
      phone: donor.phone,
      address: donor.address || '',
    });
    setFormError('');
    setModalOpen(true);
  };

  const openViewModal = async (donor) => {
    setViewDonor(donor);
    setDonorHistory([]);
    setLoadingHistory(true);
    try {
      const history = await getDonorDonationHistory(donor.id);
      setDonorHistory(history);
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err?.message || 'Unable to fetch donor donation history.',
      });
    } finally {
      setLoadingHistory(false);
    }
  };

  const validateForm = () => {
    if (form.full_name.trim().length < 2) return 'Donor name must be at least 2 characters.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim()))
      return 'Please enter a valid email address.';
    if (form.phone.replace(/\D/g, '').length < 7)
      return 'Phone number must contain at least 7 digits.';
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
      if (editingItem) {
        await updateDonor(editingItem.id, form);
        setFeedback({
          type: 'success',
          message: `Donor "${form.full_name.trim()}" updated in Supabase.`,
        });
      } else {
        await createDonor(form);
        setFeedback({
          type: 'success',
          message: `Donor "${form.full_name.trim()}" added to Supabase.`,
        });
      }
      setModalOpen(false);
      await loadDonors();
    } catch (err) {
      setFormError(err?.message || 'Failed to save donor.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteDonor(deleteTarget.id);
      setFeedback({
        type: 'success',
        message: `Donor "${deleteTarget.full_name}" deleted from Supabase.`,
      });
      setDeleteTarget(null);
      await loadDonors();
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err?.message ||
          'Cannot delete donor because linked donation transactions exist in public.donations.',
      });
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const donorTotals = useMemo(() => {
    const monetaryTotal = donorHistory
      .filter((h) => !isItemDonationType(h.donation_type))
      .reduce((sum, h) => sum + (Number(h.amount) || 0), 0);
    const itemCount = donorHistory.filter((h) => isItemDonationType(h.donation_type)).length;
    return { monetaryTotal, itemCount };
  }, [donorHistory]);

  return (
    <DashboardLayout
      title="Donor Management"
      subtitle="Add, view history, edit, search, and manage donors in public.donors"
      actions={
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 rounded-xl bg-ngo-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-ngo-700"
        >
          <Plus className="h-4 w-4" />
          Add Donor
        </button>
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

      <div className="card-surface p-5">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="relative w-full sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search donor name, email, phone, address..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-2 pl-9 pr-3 text-sm outline-none focus:border-ngo-500 focus:bg-white"
            />
          </div>
          <span className="text-xs font-medium text-slate-500">
            Showing {filtered.length} of {donors.length} donor(s)
          </span>
        </div>

        <div className="mt-5 overflow-x-auto">
          {loading ? (
            <p className="py-10 text-center text-sm text-slate-500">Loading donors...</p>
          ) : filtered.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-200 py-10 text-center text-xs text-slate-500">
              No donor records found in PostgreSQL.
            </p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-xs uppercase text-slate-500">
                  <th className="py-3 pr-4">Full Name</th>
                  <th className="py-3 pr-4">Email</th>
                  <th className="py-3 pr-4">Phone</th>
                  <th className="py-3 pr-4">Address</th>
                  <th className="py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((d) => (
                  <tr key={d.id} className="hover:bg-slate-50/70">
                    <td className="py-3 pr-4 font-semibold text-slate-900">{d.full_name}</td>
                    <td className="py-3 pr-4 text-slate-600">{d.email}</td>
                    <td className="py-3 pr-4 text-slate-600">{d.phone}</td>
                    <td className="py-3 pr-4 text-slate-600">{d.address || '—'}</td>
                    <td className="py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openViewModal(d)}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                          title="View Details & History"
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
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Add / Edit Donor Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingItem ? 'Edit Donor Details' : 'Add New Donor'}
        subtitle="Saves directly to public.donors"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
              {formError}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700">Full Name *</label>
            <input
              type="text"
              required
              value={form.full_name}
              onChange={(e) => setForm((p) => ({ ...p, full_name: e.target.value }))}
              placeholder="Rohan Verma"
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-ngo-500"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Email *</label>
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                placeholder="rohan@example.com"
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-ngo-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Phone *</label>
              <input
                type="tel"
                required
                value={form.phone}
                onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
                placeholder="+91 9876543210"
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-ngo-500"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">Address</label>
            <input
              type="text"
              value={form.address}
              onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))}
              placeholder="Street, City"
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-ngo-500"
            />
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
              {saving ? 'Saving...' : editingItem ? 'Update Donor' : 'Save Donor'}
            </button>
          </div>
        </form>
      </Modal>

      {/* View Donor Details + Donation History Modal */}
      <Modal
        open={Boolean(viewDonor)}
        onClose={() => setViewDonor(null)}
        title="Donor Profile & Donation History"
        subtitle="Live details and transactions from Supabase"
        maxWidth="max-w-2xl"
      >
        {viewDonor && (
          <div className="space-y-5">
            <div className="grid gap-4 rounded-xl bg-ngo-50/70 p-4 sm:grid-cols-2">
              <div>
                <p className="text-lg font-bold text-slate-900">{viewDonor.full_name}</p>
                <div className="mt-2 space-y-1 text-xs text-slate-600">
                  <p className="flex items-center gap-2">
                    <Mail className="h-3.5 w-3.5 text-ngo-600" />
                    {viewDonor.email}
                  </p>
                  <p className="flex items-center gap-2">
                    <Phone className="h-3.5 w-3.5 text-ngo-600" />
                    {viewDonor.phone}
                  </p>
                  <p className="flex items-center gap-2">
                    <MapPin className="h-3.5 w-3.5 text-ngo-600" />
                    {viewDonor.address || 'No address recorded'}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-ngo-100 bg-white p-3">
                  <p className="text-[11px] font-medium text-slate-500">Monetary Total</p>
                  <p className="mt-1 text-base font-extrabold text-ngo-700 tabular-nums">
                    ₹{donorTotals.monetaryTotal.toLocaleString('en-IN')}
                  </p>
                </div>
                <div className="rounded-xl border border-ngo-100 bg-white p-3">
                  <p className="text-[11px] font-medium text-slate-500">Transactions</p>
                  <p className="mt-1 text-base font-extrabold text-slate-900 tabular-nums">
                    {donorHistory.length}{' '}
                    <span className="text-[11px] font-normal text-slate-500">
                      ({donorTotals.itemCount} item)
                    </span>
                  </p>
                </div>
              </div>
            </div>

            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Donation History
              </h3>
              <div className="mt-2 max-h-64 overflow-y-auto overflow-x-auto">
                {loadingHistory ? (
                  <p className="py-6 text-center text-xs text-slate-500">
                    Loading donation history...
                  </p>
                ) : donorHistory.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-200 py-6 text-center text-xs text-slate-500">
                    No donations recorded for this donor yet.
                  </p>
                ) : (
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-100 uppercase text-slate-500">
                        <th className="py-2 pr-3">Date</th>
                        <th className="py-2 pr-3">Payment Type</th>
                        <th className="py-2 pr-3">Purpose</th>
                        <th className="py-2 pr-3">Reference</th>
                        <th className="py-2 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {donorHistory.map((item) => (
                        <tr key={item.id}>
                          <td className="py-2.5 pr-3 text-slate-600">{item.donation_date}</td>
                          <td className="py-2.5 pr-3 font-medium text-slate-800">
                            {item.donation_type}
                          </td>
                          <td className="py-2.5 pr-3 text-slate-700">{item.purpose}</td>
                          <td className="py-2.5 pr-3 text-slate-500">
                            {item.payment_reference || '—'}
                          </td>
                          <td className="py-2.5 text-right font-bold text-ngo-700 tabular-nums">
                            {isItemDonationType(item.donation_type)
                              ? 'In-Kind'
                              : `₹${Number(item.amount).toLocaleString('en-IN')}`}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>

            <div className="flex justify-end border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => setViewDonor(null)}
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
        title="Confirm Donor Deletion"
        subtitle="Donors with existing donations cannot be deleted to preserve audit integrity."
        maxWidth="max-w-md"
      >
        {deleteTarget && (
          <div className="space-y-4">
            <p className="text-sm text-slate-600">
              Are you sure you want to delete{' '}
              <strong className="text-slate-900">{deleteTarget.full_name}</strong>?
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
                {deleting ? 'Deleting...' : 'Yes, Delete Donor'}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </DashboardLayout>
  );
}
