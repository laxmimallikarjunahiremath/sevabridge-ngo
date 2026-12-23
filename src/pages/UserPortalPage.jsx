import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Boxes,
  Calendar,
  CheckCircle2,
  Clock,
  HandHeart,
  HeartHandshake,
  Home,
  IndianRupee,
  LogOut,
  Mail,
  MapPin,
  Phone,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  User,
  UserCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import UpiQrScannerCard from '../components/UpiQrScannerCard';
import { getPaymentSettings } from '../services/paymentSettingsService';
import {
  createVolunteer,
  getOwnVolunteerRecord,
  updateVolunteer,
} from '../services/volunteerService';
import { createDonor, getOwnDonorRecord, updateDonor } from '../services/donorService';
import {
  createDonation,
  isItemDonationType,
  listDonationOpportunities,
  listOwnDonations,
} from '../services/donationService';

const PAYMENT_TYPES = ['UPI', 'Cash', 'Bank Transfer', 'Item Donation'];

const VOLUNTEER_STATUS_STYLES = {
  pending: {
    badge: 'border-amber-200 bg-amber-50 text-amber-800',
    label: 'Pending Admin Review',
    hint: 'Your volunteer application has been submitted and is awaiting coordinator approval.',
  },
  approved: {
    badge: 'border-ngo-200 bg-ngo-50 text-ngo-800',
    label: 'Approved',
    hint: 'Your registration is approved! Coordinators will contact you for upcoming drives.',
  },
  active: {
    badge: 'border-ngo-600 bg-ngo-600 text-white',
    label: 'Active Volunteer',
    hint: 'You are an active SevaBridge community volunteer.',
  },
  inactive: {
    badge: 'border-slate-200 bg-slate-100 text-slate-700',
    label: 'Inactive',
    hint: 'Your volunteer status is currently marked inactive.',
  },
};

const todayStr = () => new Date().toISOString().slice(0, 10);

export default function UserPortalPage() {
  const { user, profile, updateOwnProfile, signOut } = useAuth();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState({ type: '', message: '' });

  // Personal Profile & Donor Address
  const [profileForm, setProfileForm] = useState({
    fullName: '',
    phone: '',
    address: '',
  });
  const [savingProfile, setSavingProfile] = useState(false);

  // Volunteer Registration & Status
  const [volunteerRecord, setVolunteerRecord] = useState(null);
  const [volunteerForm, setVolunteerForm] = useState({
    full_name: '',
    email: '',
    phone: '',
    address: '',
    skills: '',
    registration_date: todayStr(),
  });
  const [savingVolunteer, setSavingVolunteer] = useState(false);

  // Donations & Opportunities
  const [donorRecord, setDonorRecord] = useState(null);
  const [ownDonations, setOwnDonations] = useState([]);
  const [opportunities, setOpportunities] = useState({
    campaigns: [],
    urgentInventoryNeeds: [],
  });
  const [paymentSettings, setPaymentSettings] = useState(null);
  const [donationForm, setDonationForm] = useState({
    donor_address: '',
    amount: '',
    donation_type: 'UPI',
    purpose: '',
    payment_reference: '',
    donation_date: todayStr(),
  });
  const [savingDonation, setSavingDonation] = useState(false);

  const loadDashboard = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [vol, donor, donations, opps, paySettings] = await Promise.all([
        getOwnVolunteerRecord(user.id),
        getOwnDonorRecord(user.id),
        listOwnDonations(user.id),
        listDonationOpportunities(),
        getPaymentSettings(),
      ]);

      setProfileForm({
        fullName: profile?.full_name || '',
        phone: profile?.phone || '',
        address: donor?.address || vol?.address || '',
      });

      setVolunteerRecord(vol);
      setVolunteerForm({
        full_name: vol?.full_name || profile?.full_name || '',
        email: vol?.email || profile?.email || user.email || '',
        phone: vol?.phone || profile?.phone || '',
        address: vol?.address || donor?.address || '',
        skills: vol?.skills || '',
        registration_date: vol?.registration_date || todayStr(),
      });

      setDonorRecord(donor);
      if (donor?.address) {
        setDonationForm((prev) => ({ ...prev, donor_address: donor.address }));
      }
      setOwnDonations(donations);
      setOpportunities(opps);
      setPaymentSettings(paySettings);
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err?.message || 'Unable to load your dashboard records.',
      });
    } finally {
      setLoading(false);
    }
  }, [user, profile]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const donationTotals = useMemo(() => {
    const monetaryTotal = ownDonations
      .filter((d) => !isItemDonationType(d.donation_type))
      .reduce((sum, d) => sum + (Number(d.amount) || 0), 0);
    const itemCount = ownDonations.filter((d) => isItemDonationType(d.donation_type)).length;
    return { monetaryTotal, itemCount };
  }, [ownDonations]);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setFeedback({ type: '', message: '' });

    if (profileForm.fullName.trim().length < 2) {
      setFeedback({ type: 'error', message: 'Full name must be at least 2 characters.' });
      return;
    }

    setSavingProfile(true);
    try {
      await updateOwnProfile({
        fullName: profileForm.fullName,
        phone: profileForm.phone,
      });

      if (donorRecord) {
        const updatedDonor = await updateDonor(donorRecord.id, {
          full_name: profileForm.fullName,
          email: donorRecord.email,
          phone: profileForm.phone || donorRecord.phone,
          address: profileForm.address,
        });
        setDonorRecord(updatedDonor);
      }

      setFeedback({
        type: 'success',
        message: 'Personal details updated securely in Supabase.',
      });
    } catch (err) {
      setFeedback({ type: 'error', message: err?.message || 'Failed to update profile.' });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSaveVolunteer = async (e) => {
    e.preventDefault();
    setFeedback({ type: '', message: '' });

    if (volunteerForm.full_name.trim().length < 2) {
      setFeedback({ type: 'error', message: 'Volunteer name is required.' });
      return;
    }
    if (volunteerForm.phone.replace(/\D/g, '').length < 7) {
      setFeedback({ type: 'error', message: 'Enter a valid phone number (at least 7 digits).' });
      return;
    }

    setSavingVolunteer(true);
    try {
      if (volunteerRecord) {
        // Users cannot alter their own status; RLS also enforces this server-side
        const updated = await updateVolunteer(volunteerRecord.id, {
          full_name: volunteerForm.full_name,
          email: volunteerForm.email,
          phone: volunteerForm.phone,
          address: volunteerForm.address,
          skills: volunteerForm.skills,
          registration_date: volunteerForm.registration_date,
        });
        setVolunteerRecord(updated);
        setFeedback({
          type: 'success',
          message: 'Your volunteer details were updated in Supabase.',
        });
      } else {
        const created = await createVolunteer({
          ...volunteerForm,
          user_id: user.id,
          status: 'pending',
        });
        setVolunteerRecord(created);
        setFeedback({
          type: 'success',
          message: 'Volunteer registration submitted! Status: Pending Admin Review.',
        });
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err?.message || 'Failed to save volunteer registration.',
      });
    } finally {
      setSavingVolunteer(false);
    }
  };

  const handleSubmitDonation = async (e) => {
    e.preventDefault();
    setFeedback({ type: '', message: '' });

    const isItem = isItemDonationType(donationForm.donation_type);
    if (!isItem && (!donationForm.amount || Number(donationForm.amount) <= 0)) {
      setFeedback({
        type: 'error',
        message: 'Please enter a valid donation amount greater than ₹0.',
      });
      return;
    }
    if (
      ['UPI', 'Bank Transfer'].includes(donationForm.donation_type) &&
      !donationForm.payment_reference.trim()
    ) {
      setFeedback({
        type: 'error',
        message: `Please enter your transaction reference for ${donationForm.donation_type}.`,
      });
      return;
    }
    if (!donationForm.purpose.trim()) {
      setFeedback({ type: 'error', message: 'Please enter the purpose of your donation.' });
      return;
    }

    setSavingDonation(true);
    try {
      let activeDonor = donorRecord;
      if (!activeDonor) {
        const fallbackPhone =
          (profile?.phone || profileForm.phone || '').replace(/\D/g, '').length >= 7
            ? profile?.phone || profileForm.phone
            : '9999999999';
        activeDonor = await createDonor({
          user_id: user.id,
          full_name: profile?.full_name || profileForm.fullName || 'Community Donor',
          email: profile?.email || user.email,
          phone: fallbackPhone,
          address: donationForm.donor_address || profileForm.address,
        });
        setDonorRecord(activeDonor);
      }

      const created = await createDonation({
        donor_id: activeDonor.id,
        amount: isItem ? 0 : donationForm.amount,
        donation_type: donationForm.donation_type,
        purpose: donationForm.purpose,
        payment_reference: donationForm.payment_reference,
        donation_date: donationForm.donation_date,
        created_by: user.id,
      });

      setOwnDonations((prev) => [created, ...prev]);
      setDonationForm((prev) => ({
        ...prev,
        amount: '',
        purpose: '',
        payment_reference: '',
        donation_date: todayStr(),
      }));
      setFeedback({
        type: 'success',
        message: 'Thank you! Your donation record has been saved to Supabase.',
      });
    } catch (err) {
      setFeedback({ type: 'error', message: err?.message || 'Failed to submit donation.' });
    } finally {
      setSavingDonation(false);
    }
  };

  const handleSelectOpportunity = (purposeText) => {
    setDonationForm((prev) => ({
      ...prev,
      purpose: purposeText,
    }));
    const formEl = document.getElementById('submit-donation-section');
    if (formEl) {
      formEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleLogout = async () => {
    await signOut();
    navigate('/login', { replace: true });
  };

  const volStatus = VOLUNTEER_STATUS_STYLES[volunteerRecord?.status || 'pending'];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800">
      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6 lg:px-8">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-ngo-600 text-white shadow-sm">
              <HeartHandshake className="h-5 w-5" />
            </div>
            <div>
              <span className="block text-sm font-bold text-slate-900 sm:text-base">
                SevaBridge User Dashboard
              </span>
              <span className="block text-[11px] font-semibold uppercase tracking-wider text-ngo-700">
                {profile?.full_name || user?.email}
              </span>
            </div>
          </Link>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={loadDashboard}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:border-ngo-300 hover:bg-ngo-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Home className="h-3.5 w-3.5" />
              Home
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              <LogOut className="h-3.5 w-3.5" />
              Logout
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        {feedback.message && (
          <div
            className={`flex items-start gap-2.5 rounded-2xl border p-4 text-sm ${
              feedback.type === 'error'
                ? 'border-red-200 bg-red-50 text-red-800'
                : 'border-ngo-200 bg-ngo-50 text-ngo-900'
            }`}
          >
            {feedback.type === 'error' ? (
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
            ) : (
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-ngo-600" />
            )}
            <span>{feedback.message}</span>
          </div>
        )}

        {/* Quick Personal Summary Banner */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="card-surface p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Account Identity
            </p>
            <p className="mt-2 truncate text-base font-bold text-slate-900">
              {profile?.full_name || 'Community Member'}
            </p>
            <p className="mt-0.5 truncate text-xs text-slate-500">
              {profile?.email || user?.email}
            </p>
          </div>

          <div className="card-surface p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Volunteer Status
            </p>
            <div className="mt-2">
              {volunteerRecord ? (
                <span
                  className={`inline-flex rounded-full border px-3 py-1 text-xs font-semibold ${volStatus.badge}`}
                >
                  {volStatus.label}
                </span>
              ) : (
                <span className="inline-flex rounded-full border border-slate-200 bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
                  Not Registered Yet
                </span>
              )}
            </div>
            <p className="mt-2 text-xs text-slate-500">
              {volunteerRecord
                ? `Registered ${volunteerRecord.registration_date || ''}`
                : 'Apply below to join drives'}
            </p>
          </div>

          <div className="card-surface p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              My Monetary Contributions
            </p>
            <p className="mt-2 text-2xl font-extrabold text-ngo-700 tabular-nums">
              ₹{donationTotals.monetaryTotal.toLocaleString('en-IN')}
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              {ownDonations.length} total transaction(s)
            </p>
          </div>

          <div className="card-surface p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Privacy &amp; RLS Isolation
            </p>
            <div className="mt-2 flex items-center gap-2 text-sm font-bold text-ngo-800">
              <ShieldCheck className="h-4 w-4 text-ngo-600" />
              Own Records Only
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Scoped by Supabase RLS (<code className="font-semibold">auth.uid()</code>)
            </p>
          </div>
        </div>

        {loading ? (
          <div className="card-surface p-10 text-center text-sm text-slate-500">
            Loading your personal dashboard from Supabase...
          </div>
        ) : (
          <div className="grid gap-6 lg:grid-cols-12">
            {/* 1 & 2. View Profile & Update Personal Details */}
            <section className="card-surface p-6 lg:col-span-5">
              <div className="flex items-center gap-2.5">
                <User className="h-5 w-5 text-ngo-600" />
                <h2 className="text-base font-bold text-slate-900">
                  My Profile &amp; Personal Details
                </h2>
              </div>

              <div className="mt-4 rounded-xl border border-slate-100 bg-slate-50 p-4 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-500">Email:</span>
                  <span className="font-semibold text-slate-900">
                    {profile?.email || user?.email}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Account Role:</span>
                  <span className="rounded bg-ngo-100 px-2 py-0.5 font-semibold capitalize text-ngo-800">
                    {profile?.role || 'user'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Member Since:</span>
                  <span className="font-medium text-slate-700">
                    {profile?.created_at
                      ? new Date(profile.created_at).toLocaleDateString()
                      : '—'}
                  </span>
                </div>
              </div>

              <form onSubmit={handleSaveProfile} className="mt-5 space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={profileForm.fullName}
                    onChange={(e) =>
                      setProfileForm((p) => ({ ...p, fullName: e.target.value }))
                    }
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-ngo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Phone Number
                  </label>
                  <input
                    type="tel"
                    value={profileForm.phone}
                    onChange={(e) => setProfileForm((p) => ({ ...p, phone: e.target.value }))}
                    placeholder="+91 9876543210"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-ngo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    City / Address
                  </label>
                  <input
                    type="text"
                    value={profileForm.address}
                    onChange={(e) =>
                      setProfileForm((p) => ({ ...p, address: e.target.value }))
                    }
                    placeholder="Locality, City"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-ngo-500"
                  />
                </div>

                <button
                  type="submit"
                  disabled={savingProfile}
                  className="w-full rounded-xl bg-ngo-600 py-2.5 text-sm font-semibold text-white hover:bg-ngo-700 disabled:opacity-60"
                >
                  {savingProfile ? 'Saving Changes...' : 'Update Personal Details'}
                </button>
              </form>
            </section>

            {/* 3 & 4. Register as a Volunteer + View Volunteer Registration Status */}
            <section className="card-surface p-6 lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <UserCheck className="h-5 w-5 text-ngo-600" />
                  <h2 className="text-base font-bold text-slate-900">
                    Volunteer Registration &amp; Status
                  </h2>
                </div>

                {volunteerRecord && (
                  <span
                    className={`inline-flex rounded-full border px-3 py-1 text-xs font-semibold ${volStatus.badge}`}
                  >
                    {volStatus.label}
                  </span>
                )}
              </div>

              {volunteerRecord ? (
                <div className="mt-4 rounded-xl border border-ngo-200 bg-ngo-50/50 p-4 text-xs text-ngo-900">
                  <p className="font-semibold">{volStatus.hint}</p>
                  <p className="mt-1 flex items-center gap-1.5 text-slate-600">
                    <Calendar className="h-3.5 w-3.5 text-ngo-600" />
                    Registration Date: {volunteerRecord.registration_date}
                  </p>
                </div>
              ) : (
                <p className="mt-2 text-xs text-slate-500">
                  Register below to join our community volunteer team. Your status will begin as{' '}
                  <strong>Pending Admin Review</strong>.
                </p>
              )}

              <form onSubmit={handleSaveVolunteer} className="mt-5 grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={volunteerForm.full_name}
                    onChange={(e) =>
                      setVolunteerForm((p) => ({ ...p, full_name: e.target.value }))
                    }
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-ngo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Email *</label>
                  <input
                    type="email"
                    required
                    value={volunteerForm.email}
                    onChange={(e) =>
                      setVolunteerForm((p) => ({ ...p, email: e.target.value }))
                    }
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-ngo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Phone *</label>
                  <input
                    type="tel"
                    required
                    value={volunteerForm.phone}
                    onChange={(e) =>
                      setVolunteerForm((p) => ({ ...p, phone: e.target.value }))
                    }
                    placeholder="+91 9876543210"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-ngo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Address</label>
                  <input
                    type="text"
                    value={volunteerForm.address}
                    onChange={(e) =>
                      setVolunteerForm((p) => ({ ...p, address: e.target.value }))
                    }
                    placeholder="City / Locality"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-ngo-500"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700">
                    Skills &amp; Availability
                  </label>
                  <input
                    type="text"
                    value={volunteerForm.skills}
                    onChange={(e) =>
                      setVolunteerForm((p) => ({ ...p, skills: e.target.value }))
                    }
                    placeholder="First Aid, Food Packing, Teaching, Weekend Drives"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-ngo-500"
                  />
                </div>

                <div className="sm:col-span-2">
                  <button
                    type="submit"
                    disabled={savingVolunteer}
                    className="rounded-xl bg-ngo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-ngo-700 disabled:opacity-60"
                  >
                    {savingVolunteer
                      ? 'Saving...'
                      : volunteerRecord
                      ? 'Update My Volunteer Details'
                      : 'Register as a Volunteer'}
                  </button>
                </div>
              </form>
            </section>

            {/* 5. Submit Donation Information */}
            <section id="submit-donation-section" className="card-surface p-6 lg:col-span-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <HandHeart className="h-5 w-5 text-ngo-600" />
                  <h2 className="text-base font-bold text-slate-900">Submit Donation Information</h2>
                </div>
                <Link
                  to="/donate"
                  className="rounded-lg bg-ngo-50 px-2.5 py-1 text-xs font-semibold text-ngo-800 hover:bg-ngo-100"
                >
                  Pay via Razorpay Test Checkout &rarr;
                </Link>
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Record Cash, Direct UPI, Bank Transfer, or Item Donation details—or use Razorpay
                Test Checkout for automated gateway verification.
              </p>

              <form onSubmit={handleSubmitDonation} className="mt-5 space-y-4">
                {!donorRecord && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Your Address (for Donor Receipt)
                    </label>
                    <input
                      type="text"
                      value={donationForm.donor_address}
                      onChange={(e) =>
                        setDonationForm((p) => ({ ...p, donor_address: e.target.value }))
                      }
                      placeholder="City / Address"
                      className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-ngo-500"
                    />
                  </div>
                )}

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Payment Type *
                    </label>
                    <select
                      value={donationForm.donation_type}
                      onChange={(e) =>
                        setDonationForm((p) => ({ ...p, donation_type: e.target.value }))
                      }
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
                      Amount (₹ INR)
                    </label>
                    <input
                      type="number"
                      min={isItemDonationType(donationForm.donation_type) ? '0' : '1'}
                      step="0.01"
                      disabled={isItemDonationType(donationForm.donation_type)}
                      required={!isItemDonationType(donationForm.donation_type)}
                      value={
                        isItemDonationType(donationForm.donation_type) ? '0' : donationForm.amount
                      }
                      onChange={(e) =>
                        setDonationForm((p) => ({ ...p, amount: e.target.value }))
                      }
                      placeholder="1500"
                      className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-ngo-500 disabled:bg-slate-100"
                    />
                  </div>
                </div>

                {donationForm.donation_type === 'UPI' && (
                  <UpiQrScannerCard
                    compact
                    paymentSettings={paymentSettings}
                    amount={donationForm.amount}
                    purpose={donationForm.purpose}
                  />
                )}

                {donationForm.donation_type === 'Bank Transfer' &&
                  paymentSettings?.account_number && (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-700 space-y-1">
                      <p className="font-bold text-slate-900">NGO Bank Transfer Details</p>
                      <p>
                        Account Name:{' '}
                        <strong>
                          {paymentSettings.bank_account_name || paymentSettings.payee_name}
                        </strong>
                      </p>
                      {paymentSettings.bank_name && <p>Bank: {paymentSettings.bank_name}</p>}
                      <p>Account No: {paymentSettings.account_number}</p>
                      {paymentSettings.ifsc_code && <p>IFSC: {paymentSettings.ifsc_code}</p>}
                    </div>
                  )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700">Purpose *</label>
                  <input
                    type="text"
                    required
                    value={donationForm.purpose}
                    onChange={(e) => setDonationForm((p) => ({ ...p, purpose: e.target.value }))}
                    placeholder="Food Relief Kits / Education Fund / Medical Aid"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-ngo-500"
                  />
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Transaction Ref{' '}
                      {['UPI', 'Bank Transfer'].includes(donationForm.donation_type)
                        ? '*'
                        : '(Optional)'}
                    </label>
                    <input
                      type="text"
                      required={['UPI', 'Bank Transfer'].includes(donationForm.donation_type)}
                      value={donationForm.payment_reference}
                      onChange={(e) =>
                        setDonationForm((p) => ({ ...p, payment_reference: e.target.value }))
                      }
                      placeholder="UPI / UTR / Receipt #"
                      className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-ngo-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">Date *</label>
                    <input
                      type="date"
                      required
                      value={donationForm.donation_date}
                      onChange={(e) =>
                        setDonationForm((p) => ({ ...p, donation_date: e.target.value }))
                      }
                      className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-ngo-500"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={savingDonation}
                  className="w-full rounded-xl bg-ngo-600 py-2.5 text-sm font-semibold text-white hover:bg-ngo-700 disabled:opacity-60"
                >
                  {savingDonation ? 'Submitting...' : 'Submit Donation Information'}
                </button>
              </form>
            </section>

            {/* 6. View Own Donation History */}
            <section className="card-surface p-6 lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <IndianRupee className="h-5 w-5 text-ngo-600" />
                  <div>
                    <h2 className="text-base font-bold text-slate-900">My Donation History</h2>
                    <p className="text-xs text-slate-500">
                      Only donations linked to your account are visible here
                    </p>
                  </div>
                </div>
                <span className="rounded-lg bg-ngo-50 px-2.5 py-1 text-xs font-semibold text-ngo-800">
                  {ownDonations.length} record(s)
                </span>
              </div>

              <div className="mt-4 overflow-x-auto">
                {ownDonations.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 p-10 text-center text-xs text-slate-500">
                    You have not submitted any donations yet. Use the form on the left to record
                    your first contribution.
                  </div>
                ) : (
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-100 text-xs uppercase text-slate-500">
                        <th className="py-2.5 pr-3">Date</th>
                        <th className="py-2.5 pr-3">Purpose</th>
                        <th className="py-2.5 pr-3">Payment Type</th>
                        <th className="py-2.5 pr-3">Reference</th>
                        <th className="py-2.5 text-right">Amount (₹)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {ownDonations.map((d) => (
                        <tr key={d.id} className="hover:bg-slate-50/70">
                          <td className="py-3 pr-3 text-xs text-slate-600">{d.donation_date}</td>
                          <td className="py-3 pr-3 font-medium text-slate-900">{d.purpose}</td>
                          <td className="py-3 pr-3">
                            <span className="rounded-full bg-ngo-50 px-2.5 py-0.5 text-xs font-medium text-ngo-800">
                              {d.donation_type}
                            </span>
                          </td>
                          <td className="py-3 pr-3 text-xs text-slate-500">
                            {d.payment_reference || '—'}
                          </td>
                          <td className="py-3 text-right font-bold text-ngo-700 tabular-nums">
                            {isItemDonationType(d.donation_type)
                              ? 'Item Donation'
                              : `₹${Number(d.amount).toLocaleString('en-IN')}`}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </section>

            {/* 7. Available Donation Opportunities (Live from Supabase) */}
            <section className="card-surface p-6 lg:col-span-7">
              <div className="flex items-center gap-2.5">
                <Sparkles className="h-5 w-5 text-ngo-600" />
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Available Donation Opportunities
                  </h2>
                  <p className="text-xs text-slate-500">
                    Active relief drives and urgent low-stock inventory needs from Supabase
                  </p>
                </div>
              </div>

              <div className="mt-5 space-y-5">
                {opportunities.campaigns.length > 0 && (
                  <div className="grid gap-3 sm:grid-cols-2">
                    {opportunities.campaigns.map((camp) => (
                      <div
                        key={camp.id}
                        className="flex flex-col justify-between rounded-xl border border-ngo-200 bg-ngo-50/40 p-4"
                      >
                        <div>
                          <span className="rounded-md bg-white px-2 py-0.5 text-[11px] font-semibold text-ngo-800">
                            {camp.category}
                          </span>
                          <h3 className="mt-2 text-sm font-bold text-slate-900">{camp.title}</h3>
                          <p className="mt-1 text-xs text-slate-600">{camp.description}</p>
                        </div>
                        <div className="mt-4 flex items-center justify-between border-t border-ngo-100 pt-3">
                          <span className="text-xs font-semibold text-ngo-800">
                            Target: ₹{Number(camp.target_amount).toLocaleString('en-IN')}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleSelectOpportunity(camp.title)}
                            className="rounded-lg bg-ngo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-ngo-700"
                          >
                            Support Cause
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div>
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                    <Boxes className="h-4 w-4 text-ngo-600" />
                    Urgent Inventory Needs (Low / Out of Stock Items)
                  </div>

                  {opportunities.urgentInventoryNeeds.length === 0 &&
                  opportunities.campaigns.length === 0 ? (
                    <div className="mt-3 rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
                      No urgent inventory shortages or active drives are currently listed. You can
                      still submit a general donation above.
                    </div>
                  ) : opportunities.urgentInventoryNeeds.length === 0 ? (
                    <p className="mt-2 text-xs text-slate-500">
                      All warehouse inventory items are currently above minimum stock thresholds.
                    </p>
                  ) : (
                    <div className="mt-3 grid gap-3 sm:grid-cols-2">
                      {opportunities.urgentInventoryNeeds.map((item) => (
                        <div
                          key={item.id}
                          className="flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/50 p-3.5"
                        >
                          <div>
                            <p className="text-sm font-bold text-slate-900">{item.item_name}</p>
                            <p className="text-xs text-slate-600">
                              {item.category} &bull; Only {item.quantity} {item.unit} left
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              handleSelectOpportunity(`Restock: ${item.item_name} (${item.category})`)
                            }
                            className="shrink-0 rounded-lg bg-ngo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-ngo-700"
                          >
                            Contribute
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </section>

            {/* 8. View NGO Contact Information */}
            <section className="card-surface p-6 lg:col-span-5">
              <div className="flex items-center gap-2.5">
                <MapPin className="h-5 w-5 text-ngo-600" />
                <h2 className="text-base font-bold text-slate-900">NGO Contact Information</h2>
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Reach our coordinators for supply drop-offs, receipts, or volunteer drives.
              </p>

              <div className="mt-5 space-y-3 text-xs">
                <div className="flex items-start gap-3 rounded-xl border border-slate-100 bg-slate-50 p-3.5">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-ngo-600" />
                  <div>
                    <p className="font-bold text-slate-900">Community Resource Hub</p>
                    <p className="mt-0.5 text-slate-600">
                      Engineering College Mangalore
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3 rounded-xl border border-slate-100 bg-slate-50 p-3.5">
                  <Mail className="mt-0.5 h-4 w-4 shrink-0 text-ngo-600" />
                  <div>
                    <p className="font-bold text-slate-900">Email Desk</p>
                    <p className="mt-0.5 text-slate-600">chandanbhagoji53@gmail.com</p>
                    <p className="text-slate-500">General &amp; Donation Inquiries</p>
                  </div>
                </div>

                <div className="flex items-start gap-3 rounded-xl border border-slate-100 bg-slate-50 p-3.5">
                  <Phone className="mt-0.5 h-4 w-4 shrink-0 text-ngo-600" />
                  <div>
                    <p className="font-bold text-slate-900">Helpline</p>
                    <p className="mt-0.5 text-slate-600">+91 8088036858</p>
                  </div>
                </div>

                <div className="flex items-start gap-3 rounded-xl border border-slate-100 bg-slate-50 p-3.5">
                  <Clock className="mt-0.5 h-4 w-4 shrink-0 text-ngo-600" />
                  <div>
                    <p className="font-bold text-slate-900">Office Hours</p>
                    <p className="mt-0.5 text-slate-600">Monday – Saturday, 9:00 AM – 6:00 PM IST</p>
                  </div>
                </div>
              </div>
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
