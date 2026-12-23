import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  CreditCard,
  Database,
  FlaskConical,
  Info,
  KeyRound,
  QrCode,
  ShieldCheck,
  User,
} from 'lucide-react';
import DashboardLayout from '../components/DashboardLayout';
import UpiQrScannerCard from '../components/UpiQrScannerCard';
import { useAuth } from '../context/AuthContext';
import { getPaymentSettings, savePaymentSettings } from '../services/paymentSettingsService';

export default function AdminSettingsPage() {
  const { user, profile, updateOwnProfile, updatePassword, isSupabaseConfigured } = useAuth();

  const [profileForm, setProfileForm] = useState({
    fullName: profile?.full_name || '',
    phone: profile?.phone || '',
  });

  useEffect(() => {
    if (profile) {
      setProfileForm({
        fullName: profile.full_name || '',
        phone: profile.phone || '',
      });
    }
  }, [profile]);
  const [passwordForm, setPasswordForm] = useState({
    password: '',
    confirmPassword: '',
  });

  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [savingPayment, setSavingPayment] = useState(false);
  const [paymentForm, setPaymentForm] = useState({
    payee_name: 'SevaBridge NGO',
    upi_id: '',
    bank_account_name: '',
    bank_name: '',
    account_number: '',
    ifsc_code: '',
  });
  const [gatewayStatus, setGatewayStatus] = useState({
    razorpay_configured: false,
    supabase_admin_configured: false,
    webhook_configured: false,
    mode: 'test',
  });
  const [feedback, setFeedback] = useState({ type: '', message: '' });

  useEffect(() => {
    getPaymentSettings().then((settings) => {
      if (settings) setPaymentForm(settings);
    });
    fetch('/api/razorpay/verify-payment?mode=status')
      .then((r) => (r.ok ? r.json() : null))
      .then((status) => {
        if (status) setGatewayStatus(status);
      })
      .catch(() => {});
  }, []);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    setFeedback({ type: '', message: '' });
    try {
      await updateOwnProfile(profileForm);
      setFeedback({ type: 'success', message: 'Administrator profile updated in Supabase.' });
    } catch (err) {
      setFeedback({ type: 'error', message: err?.message || 'Unable to update profile.' });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleUpdatePassword = async (e) => {
    e.preventDefault();
    setFeedback({ type: '', message: '' });

    if (passwordForm.password.length < 6) {
      setFeedback({ type: 'error', message: 'Password must be at least 6 characters.' });
      return;
    }

    if (passwordForm.password !== passwordForm.confirmPassword) {
      setFeedback({ type: 'error', message: 'Passwords do not match.' });
      return;
    }

    setSavingPassword(true);
    try {
      await updatePassword(passwordForm.password);
      setPasswordForm({ password: '', confirmPassword: '' });
      setFeedback({ type: 'success', message: 'Administrator password updated securely.' });
    } catch (err) {
      setFeedback({ type: 'error', message: err?.message || 'Failed to update password.' });
    } finally {
      setSavingPassword(false);
    }
  };

  const handleSavePaymentSettings = async (e) => {
    e.preventDefault();
    setFeedback({ type: '', message: '' });

    const trimmedUpi = paymentForm.upi_id.trim();
    if (trimmedUpi && !/^[\w.-]+@[\w.-]+$/.test(trimmedUpi)) {
      setFeedback({
        type: 'error',
        message: 'Please enter a valid UPI ID (format: username@bankhandle) or leave it blank for Test Mode Demo Preview.',
      });
      return;
    }

    setSavingPayment(true);
    try {
      const saved = await savePaymentSettings(paymentForm);
      setPaymentForm(saved);
      setFeedback({
        type: 'success',
        message: trimmedUpi
          ? 'Direct UPI QR & Bank settings saved to Supabase! Donors can now scan your registered UPI QR.'
          : 'Settings saved. No UPI ID is stored, so the Demo QR Preview remains active in Test Mode.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err?.message ||
          'Failed to save payment settings. Make sure migration 007_ngo_payment_settings.sql has been run in Supabase.',
      });
    } finally {
      setSavingPayment(false);
    }
  };

  return (
    <DashboardLayout
      title="Admin Settings"
      subtitle="Manage your administrator profile, password security, and database status"
    >
      {feedback.message && (
        <div
          className={`mb-6 flex items-start gap-2.5 rounded-2xl border p-4 text-sm ${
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

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Admin Profile */}
        <div className="card-surface p-6 lg:col-span-6">
          <div className="flex items-center gap-2.5">
            <User className="h-5 w-5 text-ngo-600" />
            <h2 className="text-base font-bold text-slate-900">Administrator Profile</h2>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Account: <span className="font-semibold">{profile?.email || user?.email}</span> (Role:{' '}
            <code className="rounded bg-ngo-50 px-1.5 py-0.5 text-ngo-800">
              {profile?.role || 'admin'}
            </code>
            )
          </p>

          <form onSubmit={handleSaveProfile} className="mt-5 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Full Name</label>
              <input
                type="text"
                required
                value={profileForm.fullName}
                onChange={(e) => setProfileForm((p) => ({ ...p, fullName: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-ngo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Phone Number</label>
              <input
                type="tel"
                value={profileForm.phone}
                onChange={(e) => setProfileForm((p) => ({ ...p, phone: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-ngo-500"
              />
            </div>

            <button
              type="submit"
              disabled={savingProfile}
              className="rounded-xl bg-ngo-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-ngo-700 disabled:opacity-60"
            >
              {savingProfile ? 'Saving...' : 'Save Profile'}
            </button>
          </form>
        </div>

        {/* Password Update */}
        <div className="card-surface p-6 lg:col-span-6">
          <div className="flex items-center gap-2.5">
            <KeyRound className="h-5 w-5 text-ngo-600" />
            <h2 className="text-base font-bold text-slate-900">Change Password</h2>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Updates credentials directly inside Supabase Auth.
          </p>

          <form onSubmit={handleUpdatePassword} className="mt-5 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700">New Password</label>
              <input
                type="password"
                required
                minLength={6}
                value={passwordForm.password}
                onChange={(e) => setPasswordForm((p) => ({ ...p, password: e.target.value }))}
                placeholder="At least 6 characters"
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-ngo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Confirm New Password
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={passwordForm.confirmPassword}
                onChange={(e) =>
                  setPasswordForm((p) => ({ ...p, confirmPassword: e.target.value }))
                }
                placeholder="Repeat new password"
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-ngo-500"
              />
            </div>

            <button
              type="submit"
              disabled={savingPassword}
              className="rounded-xl bg-slate-900 px-5 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
            >
              {savingPassword ? 'Updating...' : 'Update Password'}
            </button>
          </form>
        </div>

        {/* Payment & UPI QR Scanner Settings */}
        <div className="card-surface p-6 lg:col-span-12">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-2.5">
              <QrCode className="h-5 w-5 text-ngo-600" />
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Donation UPI QR Scanner &amp; Bank Settings
                </h2>
                <p className="text-xs text-slate-500">
                  Manage Direct UPI QR &amp; Bank Transfer details separately from Razorpay Test
                  Checkout.
                </p>
              </div>
            </div>

            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold ${
                gatewayStatus.mode === 'live'
                  ? 'border-ngo-200 bg-ngo-50 text-ngo-800'
                  : 'border-amber-200 bg-amber-50 text-amber-900'
              }`}
            >
              <FlaskConical className="h-3.5 w-3.5" />
              {gatewayStatus.mode === 'live'
                ? 'Razorpay Live Mode'
                : 'Razorpay Test Mode Active'}
            </span>
          </div>

          {/* Separation Banner: Razorpay Test Checkout vs Direct UPI QR */}
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-ngo-200 bg-ngo-50/40 p-4 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-bold text-ngo-900">
                  <CreditCard className="h-4 w-4 text-ngo-600" />
                  1. Razorpay Test Checkout (Gateway)
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    gatewayStatus.razorpay_configured
                      ? 'bg-ngo-100 text-ngo-800'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {gatewayStatus.razorpay_configured ? 'Keys Configured' : 'Keys Pending in .env.local'}
                </span>
              </div>
              <p className="mt-1.5 leading-relaxed text-slate-600">
                Runs on <Link to="/donate" className="font-semibold text-ngo-700 underline">/donate</Link>{' '}
                using server-side Razorpay orders &amp; signature verification. No merchant UPI ID
                is required here in Test Mode, and verified test transactions are recorded in{' '}
                <code className="font-semibold">public.donations</code> and shown in{' '}
                <Link to="/admin/donations" className="font-semibold text-ngo-700 underline">
                  Admin Donations
                </Link>.
              </p>
            </div>

            <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-4 text-xs">
              <div className="flex items-center gap-1.5 font-bold text-amber-900">
                <Info className="h-4 w-4 text-amber-600" />
                2. Direct UPI QR &amp; Bank Transfer (Manual Reference)
              </div>
              <p className="mt-1.5 leading-relaxed text-amber-900/90">
                <strong>Real UPI payments require a valid registered UPI ID.</strong> Leaving the
                UPI ID blank shows a safe <strong>Demo QR Preview</strong> (with no fake UPI ID or
                fake bank details) until you save your NGO&apos;s real registered UPI ID below.
              </p>
            </div>
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-12">
            <form onSubmit={handleSavePaymentSettings} className="space-y-4 lg:col-span-7">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Payee / NGO Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={paymentForm.payee_name}
                    onChange={(e) =>
                      setPaymentForm((p) => ({ ...p, payee_name: e.target.value }))
                    }
                    placeholder="SevaBridge NGO"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-ngo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Registered UPI ID (Leave blank for Demo Preview)
                  </label>
                  <input
                    type="text"
                    value={paymentForm.upi_id}
                    onChange={(e) => setPaymentForm((p) => ({ ...p, upi_id: e.target.value }))}
                    placeholder="Optional — enter your real UPI ID"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-ngo-500"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Bank Name (Optional)
                  </label>
                  <input
                    type="text"
                    value={paymentForm.bank_name}
                    onChange={(e) =>
                      setPaymentForm((p) => ({ ...p, bank_name: e.target.value }))
                    }
                    placeholder="Enter bank name if accepting NEFT/IMPS"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-ngo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Account Holder Name (Optional)
                  </label>
                  <input
                    type="text"
                    value={paymentForm.bank_account_name}
                    onChange={(e) =>
                      setPaymentForm((p) => ({ ...p, bank_account_name: e.target.value }))
                    }
                    placeholder="Official NGO account name"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-ngo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Account Number (Optional)
                  </label>
                  <input
                    type="text"
                    value={paymentForm.account_number}
                    onChange={(e) =>
                      setPaymentForm((p) => ({ ...p, account_number: e.target.value }))
                    }
                    placeholder="Leave blank if not configured"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-ngo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    IFSC Code (Optional)
                  </label>
                  <input
                    type="text"
                    value={paymentForm.ifsc_code}
                    onChange={(e) =>
                      setPaymentForm((p) => ({ ...p, ifsc_code: e.target.value }))
                    }
                    placeholder="Leave blank if not configured"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm uppercase outline-none focus:border-ngo-500"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={savingPayment}
                className="rounded-xl bg-ngo-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-ngo-700 disabled:opacity-60"
              >
                {savingPayment ? 'Saving...' : 'Save Direct UPI & Bank Settings'}
              </button>
            </form>

            <div className="lg:col-span-5">
              <p className="mb-2 text-xs font-semibold text-slate-700">
                {paymentForm.upi_id.trim()
                  ? 'Live Direct UPI QR Preview'
                  : 'Test Mode Demo QR Preview'}
              </p>
              <UpiQrScannerCard compact paymentSettings={paymentForm} allowDemoPreview />
            </div>
          </div>
        </div>

        {/* Security & Connection Overview */}
        <div className="card-surface p-6 lg:col-span-12">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-ngo-50 text-ngo-600">
                <Database className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Database &amp; Security Configuration
                </h2>
                <p className="text-xs text-slate-500">
                  Supabase Auth + PostgreSQL RLS + Realtime Publication
                </p>
              </div>
            </div>

            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
                isSupabaseConfigured
                  ? 'bg-ngo-100 text-ngo-800'
                  : 'bg-amber-100 text-amber-800'
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              {isSupabaseConfigured ? 'Connected & RLS Active' : 'Pending .env.local'}
            </span>
          </div>

          <div className="mt-4 grid gap-4 text-xs text-slate-600 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-100 bg-slate-50 p-4">
              <p className="font-bold text-slate-900">Role Protection</p>
              <p className="mt-1">
                Admins are verified server-side via <code className="font-semibold">is_admin()</code>.
                Public signup cannot assign admin privileges.
              </p>
            </div>
            <div className="rounded-xl border border-slate-100 bg-slate-50 p-4">
              <p className="font-bold text-slate-900">Atomic Distributions</p>
              <p className="mt-1">
                PostgreSQL triggers validate stock and deduct quantities automatically whenever a
                resource distribution is created.
              </p>
            </div>
            <div className="rounded-xl border border-slate-100 bg-slate-50 p-4">
              <p className="font-bold text-slate-900">Real-Time Sync</p>
              <p className="mt-1">
                Migration <code className="font-semibold">003_realtime_and_dashboard_rpc.sql</code>{' '}
                pushes live table changes to the Admin Dashboard.
              </p>
            </div>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
