import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Phone,
  User,
  UserPlus,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function UserRegistrationPage() {
  const { user, isAdmin, isSupabaseConfigured, signUp } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
  });
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  if (user) {
    return <Navigate to={isAdmin ? '/admin/dashboard' : '/user/dashboard'} replace />;
  }

  const handleChange = (field) => (e) => {
    setForm((prev) => ({ ...prev, [field]: e.target.value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMessage('');

    const trimmedName = form.fullName.trim();
    const trimmedEmail = form.email.trim().toLowerCase();
    const phoneDigits = form.phone.replace(/\D/g, '');

    if (trimmedName.length < 2) {
      setError('Full name must be at least 2 characters.');
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('Please enter a valid email address.');
      return;
    }

    if (phoneDigits.length < 7 || phoneDigits.length > 15) {
      setError('Please enter a valid phone number (7 to 15 digits).');
      return;
    }

    if (form.password.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }

    if (form.password !== form.confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const data = await signUp({
        email: trimmedEmail,
        password: form.password,
        fullName: trimmedName,
        phone: form.phone,
      });

      if (data.session) {
        navigate('/user/dashboard', { replace: true });
      } else {
        setSuccessMessage(
          'Registration successful! Please check your email inbox to verify your account, then sign in on the User Login page.'
        );
        setForm({
          fullName: '',
          email: '',
          phone: '',
          password: '',
          confirmPassword: '',
        });
      }
    } catch (err) {
      const msg = err?.message || 'Unable to register account.';
      if (msg.toLowerCase().includes('already registered')) {
        setError('An account with this email already exists. Please sign in instead.');
      } else {
        setError(msg);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col justify-center bg-slate-50 px-4 py-12 sm:px-6 lg:px-8">
      <div className="mx-auto w-full max-w-md">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 transition-colors hover:text-ngo-700"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Homepage
        </Link>

        <div className="mt-5 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-md">
          <div className="bg-gradient-to-r from-ngo-600 to-ngo-700 px-8 py-6 text-white">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/15 text-white">
                <UserPlus className="h-6 w-6" />
              </div>
              <div>
                <span className="block text-[11px] font-semibold uppercase tracking-wider text-ngo-100">
                  Community Member Signup
                </span>
                <h1 className="text-xl font-bold tracking-tight">User Registration</h1>
              </div>
            </div>
            <p className="mt-2.5 text-xs leading-relaxed text-ngo-50">
              Create your donor and volunteer account. Passwords are encrypted and stored securely
              by Supabase Auth.
            </p>
          </div>

          <div className="p-8">
            {!isSupabaseConfigured && (
              <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <span>
                  Configure <code className="font-semibold">.env.local</code> before registering new
                  accounts.
                </span>
              </div>
            )}

            {error && (
              <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-800">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                <span>{error}</span>
              </div>
            )}

            {successMessage && (
              <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-ngo-200 bg-ngo-50 p-3.5 text-xs text-ngo-900">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-ngo-600" />
                <div className="space-y-1.5">
                  <p>{successMessage}</p>
                  <Link
                    to="/login"
                    className="inline-block font-semibold text-ngo-700 underline hover:text-ngo-800"
                  >
                    Go to User Login &rarr;
                  </Link>
                </div>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="reg-name" className="block text-xs font-semibold text-slate-700">
                  Full Name
                </label>
                <div className="relative mt-1.5">
                  <User className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                  <input
                    id="reg-name"
                    type="text"
                    required
                    autoComplete="name"
                    value={form.fullName}
                    onChange={handleChange('fullName')}
                    placeholder="Aarav Sharma"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-2.5 pl-10 pr-3.5 text-sm text-slate-900 outline-none focus:border-ngo-500 focus:bg-white focus:ring-2 focus:ring-ngo-500/20"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="reg-email" className="block text-xs font-semibold text-slate-700">
                  Email
                </label>
                <div className="relative mt-1.5">
                  <Mail className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                  <input
                    id="reg-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={form.email}
                    onChange={handleChange('email')}
                    placeholder="aarav@example.com"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-2.5 pl-10 pr-3.5 text-sm text-slate-900 outline-none focus:border-ngo-500 focus:bg-white focus:ring-2 focus:ring-ngo-500/20"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="reg-phone" className="block text-xs font-semibold text-slate-700">
                  Phone Number
                </label>
                <div className="relative mt-1.5">
                  <Phone className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                  <input
                    id="reg-phone"
                    type="tel"
                    required
                    autoComplete="tel"
                    value={form.phone}
                    onChange={handleChange('phone')}
                    placeholder="+91 9876543210"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-2.5 pl-10 pr-3.5 text-sm text-slate-900 outline-none focus:border-ngo-500 focus:bg-white focus:ring-2 focus:ring-ngo-500/20"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="reg-pass" className="block text-xs font-semibold text-slate-700">
                  Password
                </label>
                <div className="relative mt-1.5">
                  <Lock className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                  <input
                    id="reg-pass"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    autoComplete="new-password"
                    value={form.password}
                    onChange={handleChange('password')}
                    placeholder="At least 6 characters"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-2.5 pl-10 pr-10 text-sm text-slate-900 outline-none focus:border-ngo-500 focus:bg-white focus:ring-2 focus:ring-ngo-500/20"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="reg-confirm"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Confirm Password
                </label>
                <div className="relative mt-1.5">
                  <Lock className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                  <input
                    id="reg-confirm"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    autoComplete="new-password"
                    value={form.confirmPassword}
                    onChange={handleChange('confirmPassword')}
                    placeholder="Re-enter password"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-2.5 pl-10 pr-3.5 text-sm text-slate-900 outline-none focus:border-ngo-500 focus:bg-white focus:ring-2 focus:ring-ngo-500/20"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting || !isSupabaseConfigured}
                className="w-full rounded-xl bg-ngo-600 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-ngo-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting ? 'Creating Account...' : 'Register'}
              </button>
            </form>

            <p className="mt-6 border-t border-slate-100 pt-4 text-center text-xs text-slate-500">
              Already have an account?{' '}
              <Link to="/login" className="font-semibold text-ngo-700 hover:underline">
                User Login
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
