import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Eye,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Search,
  Trash2,
  Wrench,
} from 'lucide-react';
import DashboardLayout from '../components/DashboardLayout';
import Modal from '../components/Modal';
import {
  createVolunteer,
  deleteVolunteer,
  listVolunteers,
  updateVolunteer,
} from '../services/volunteerService';

const todayStr = () => new Date().toISOString().slice(0, 10);

const EMPTY_FORM = {
  full_name: '',
  email: '',
  phone: '',
  address: '',
  skills: '',
  registration_date: todayStr(),
  status: 'active',
};

const STATUS_BADGE = {
  pending: 'bg-amber-50 text-amber-800 border-amber-200',
  approved: 'bg-ngo-50 text-ngo-800 border-ngo-200',
  active: 'bg-ngo-600 text-white border-ngo-600',
  inactive: 'bg-slate-100 text-slate-600 border-slate-200',
};

export default function VolunteersPage() {
  const [volunteers, setVolunteers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [skillFilter, setSkillFilter] = useState('all');
  const [monthFilter, setMonthFilter] = useState('');

  const [feedback, setFeedback] = useState({ type: '', message: '' });
  const [modalOpen, setModalOpen] = useState(false);
  const [viewItem, setViewItem] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const [editingItem, setEditingItem] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const loadVolunteers = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await listVolunteers();
      setVolunteers(rows);
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err?.message || 'Unable to load volunteers from Supabase.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadVolunteers();
  }, [loadVolunteers]);

  const availableSkills = useMemo(() => {
    const set = new Set();
    volunteers.forEach((v) => {
      (v.skills || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .forEach((s) => set.add(s));
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [volunteers]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return volunteers.filter((v) => {
      const regDate = v.registration_date || (v.created_at || '').slice(0, 10);
      const matchesSearch =
        !q ||
        v.full_name.toLowerCase().includes(q) ||
        v.email.toLowerCase().includes(q) ||
        v.phone.toLowerCase().includes(q) ||
        (v.skills || '').toLowerCase().includes(q) ||
        (v.address || '').toLowerCase().includes(q);

      const matchesSkill =
        skillFilter === 'all' ||
        (v.skills || '')
          .toLowerCase()
          .split(',')
          .map((s) => s.trim())
          .includes(skillFilter.toLowerCase());

      const matchesMonth = !monthFilter || regDate.startsWith(monthFilter);

      return matchesSearch && matchesSkill && matchesMonth;
    });
  }, [volunteers, search, skillFilter, monthFilter]);

  const openCreateModal = () => {
    setEditingItem(null);
    setForm({ ...EMPTY_FORM, registration_date: todayStr(), status: 'active' });
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (vol) => {
    setEditingItem(vol);
    setForm({
      full_name: vol.full_name,
      email: vol.email,
      phone: vol.phone,
      address: vol.address || '',
      skills: vol.skills || '',
      registration_date: vol.registration_date || (vol.created_at || '').slice(0, 10) || todayStr(),
      status: vol.status || 'pending',
    });
    setFormError('');
    setModalOpen(true);
  };

  const validateForm = () => {
    if (form.full_name.trim().length < 2) return 'Full name must be at least 2 characters.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim()))
      return 'Please enter a valid email address.';
    if (form.phone.replace(/\D/g, '').length < 7)
      return 'Phone number must contain at least 7 digits.';
    if (!form.registration_date) return 'Registration date is required.';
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
        await updateVolunteer(editingItem.id, form);
        setFeedback({
          type: 'success',
          message: `Volunteer "${form.full_name.trim()}" updated in Supabase.`,
        });
      } else {
        await createVolunteer(form);
        setFeedback({
          type: 'success',
          message: `Volunteer "${form.full_name.trim()}" added to Supabase.`,
        });
      }
      setModalOpen(false);
      await loadVolunteers();
    } catch (err) {
      setFormError(err?.message || 'Failed to save volunteer record.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteVolunteer(deleteTarget.id);
      setFeedback({
        type: 'success',
        message: `Volunteer "${deleteTarget.full_name}" deleted from Supabase.`,
      });
      setDeleteTarget(null);
      await loadVolunteers();
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err?.message || 'Failed to delete volunteer.',
      });
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <DashboardLayout
      title="Volunteer Management"
      subtitle="Add, view, edit, search, filter, and remove volunteer records in public.volunteers"
      actions={
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 rounded-xl bg-ngo-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-ngo-700"
        >
          <Plus className="h-4 w-4" />
          Add Volunteer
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
        {/* Search & Filters */}
        <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, email, phone, skills..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-2 pl-9 pr-3 text-sm outline-none focus:border-ngo-500 focus:bg-white"
              />
            </div>

            <select
              value={skillFilter}
              onChange={(e) => setSkillFilter(e.target.value)}
              aria-label="Filter by skill"
              className="rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-sm outline-none focus:border-ngo-500"
            >
              <option value="all">All Skills</option>
              {availableSkills.map((skill) => (
                <option key={skill} value={skill}>
                  {skill}
                </option>
              ))}
            </select>

            <input
              type="month"
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
              aria-label="Filter by registration month"
              className="rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-sm outline-none focus:border-ngo-500"
            />

            {(search || skillFilter !== 'all' || monthFilter) && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setSkillFilter('all');
                  setMonthFilter('');
                }}
                className="text-xs font-semibold text-ngo-700 hover:underline"
              >
                Clear Filters
              </button>
            )}
          </div>

          <span className="text-xs font-medium text-slate-500">
            Showing {filtered.length} of {volunteers.length} volunteer(s)
          </span>
        </div>

        {/* Table */}
        <div className="mt-5 overflow-x-auto">
          {loading ? (
            <p className="py-10 text-center text-sm text-slate-500">Loading volunteers...</p>
          ) : filtered.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-200 py-10 text-center text-xs text-slate-500">
              No volunteer records match your current search/filters.
            </p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-xs uppercase text-slate-500">
                  <th className="py-3 pr-4">Full Name</th>
                  <th className="py-3 pr-4">Email</th>
                  <th className="py-3 pr-4">Phone</th>
                  <th className="py-3 pr-4">Skills</th>
                  <th className="py-3 pr-4">Status</th>
                  <th className="py-3 pr-4">Reg. Date</th>
                  <th className="py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((v) => (
                  <tr key={v.id} className="hover:bg-slate-50/70">
                    <td className="py-3 pr-4">
                      <p className="font-semibold text-slate-900">{v.full_name}</p>
                      <p className="text-xs text-slate-500">{v.address || 'No address'}</p>
                    </td>
                    <td className="py-3 pr-4 text-slate-600">{v.email}</td>
                    <td className="py-3 pr-4 text-slate-600">{v.phone}</td>
                    <td className="py-3 pr-4 text-xs text-slate-600">{v.skills || '—'}</td>
                    <td className="py-3 pr-4">
                      <span
                        className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold capitalize ${
                          STATUS_BADGE[v.status || 'pending'] || STATUS_BADGE.pending
                        }`}
                      >
                        {v.status || 'pending'}
                      </span>
                    </td>
                    <td className="py-3 pr-4 text-xs text-slate-500">
                      {v.registration_date || (v.created_at || '').slice(0, 10)}
                    </td>
                    <td className="py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setViewItem(v)}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                          title="View Details"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(v)}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-ngo-50 hover:text-ngo-700"
                          title="Edit"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(v)}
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

      {/* Add / Edit Volunteer Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingItem ? 'Edit Volunteer Details' : 'Add New Volunteer'}
        subtitle="Saves directly to public.volunteers"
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
              placeholder="Priya Nair"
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
                placeholder="priya@example.com"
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

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Address</label>
              <input
                type="text"
                value={form.address}
                onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))}
                placeholder="Locality, City"
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-ngo-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Registration Date *
              </label>
              <input
                type="date"
                required
                value={form.registration_date}
                onChange={(e) => setForm((p) => ({ ...p, registration_date: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-ngo-500"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Skills (comma-separated)
              </label>
              <input
                type="text"
                value={form.skills}
                onChange={(e) => setForm((p) => ({ ...p, skills: e.target.value }))}
                placeholder="First Aid, Logistics, Teaching"
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-ngo-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Volunteer Status
              </label>
              <select
                value={form.status}
                onChange={(e) => setForm((p) => ({ ...p, status: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-ngo-500"
              >
                <option value="pending">Pending</option>
                <option value="approved">Approved</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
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
              {saving ? 'Saving...' : editingItem ? 'Update Volunteer' : 'Save Volunteer'}
            </button>
          </div>
        </form>
      </Modal>

      {/* View Volunteer Details Modal */}
      <Modal
        open={Boolean(viewItem)}
        onClose={() => setViewItem(null)}
        title="Volunteer Profile Details"
        subtitle="Verified record from public.volunteers"
      >
        {viewItem && (
          <div className="space-y-4">
            <div className="rounded-xl bg-ngo-50/70 p-4">
              <p className="text-lg font-bold text-slate-900">{viewItem.full_name}</p>
              <p className="mt-0.5 text-xs font-medium text-ngo-800">
                Registered on {viewItem.registration_date || (viewItem.created_at || '').slice(0, 10)}
              </p>
            </div>

            <dl className="space-y-3 text-sm">
              <div className="flex items-center gap-3">
                <Mail className="h-4 w-4 text-ngo-600" />
                <div>
                  <dt className="text-xs text-slate-500">Email</dt>
                  <dd className="font-medium text-slate-900">{viewItem.email}</dd>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <Phone className="h-4 w-4 text-ngo-600" />
                <div>
                  <dt className="text-xs text-slate-500">Phone</dt>
                  <dd className="font-medium text-slate-900">{viewItem.phone}</dd>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <MapPin className="h-4 w-4 text-ngo-600" />
                <div>
                  <dt className="text-xs text-slate-500">Address</dt>
                  <dd className="font-medium text-slate-900">{viewItem.address || 'Not provided'}</dd>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <Wrench className="h-4 w-4 text-ngo-600" />
                <div>
                  <dt className="text-xs text-slate-500">Skills</dt>
                  <dd className="font-medium text-slate-900">{viewItem.skills || 'Not specified'}</dd>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <Calendar className="h-4 w-4 text-ngo-600" />
                <div>
                  <dt className="text-xs text-slate-500">Created Timestamp</dt>
                  <dd className="font-medium text-slate-900">
                    {new Date(viewItem.created_at).toLocaleString()}
                  </dd>
                </div>
              </div>
            </dl>

            <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => {
                  const target = viewItem;
                  setViewItem(null);
                  openEditModal(target);
                }}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Edit Details
              </button>
              <button
                type="button"
                onClick={() => setViewItem(null)}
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
        title="Confirm Volunteer Deletion"
        subtitle="This action removes the record permanently from Supabase."
        maxWidth="max-w-md"
      >
        {deleteTarget && (
          <div className="space-y-4">
            <p className="text-sm text-slate-600">
              Are you sure you want to delete{' '}
              <strong className="text-slate-900">{deleteTarget.full_name}</strong> (
              {deleteTarget.email})?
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
                {deleting ? 'Deleting...' : 'Yes, Delete Volunteer'}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </DashboardLayout>
  );
}
