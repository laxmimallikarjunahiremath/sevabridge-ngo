import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  HeartHandshake,
  KeyRound,
  Lock,
  Mail,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function UserLoginPage() {
  const { user, isAdmin, isSupabaseConfigured, signIn, signOut, requestPasswordReset } =
    useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [forgotMode, setForgotMode] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  if (user) {
    return <Navigate to={isAdmin ? '/admin/dashboard' : '/user/dashboard'} replace />;
  }

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');

    const trimmedEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('Please enter a valid email address.');
      return;
    }

    if (!password) {
      setError('Please enter your password.');
      return;
    }

    setSubmitting(true);
    try {
      const authResult = await signIn({ email: trimmedEmail, password });

      // Keep admin and user login portals strictly separated
      if (authResult.isAdmin) {
        await signOut();
        setError(
          'Administrator accounts must sign in through the dedicated Admin Login page.'
        );
        return;
      }

      const redirectTo = location.state?.from?.pathname;
      const safeTarget =
        redirectTo && !redirectTo.startsWith('/admin') ? redirectTo : '/user/dashboard';
      navigate(safeTarget, { replace: true });
    } catch (err) {
      const msg = err?.message || 'Invalid email or password.';
      if (msg.toLowerCase().includes('email not confirmed')) {
        setError('Please verify your email address from the confirmation link before logging in.');
      } else if (msg.toLowerCase().includes('invalid login credentials')) {
        setError('Incorrect email or password. Please try again.');
      } else {
        setError(msg);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotPassword = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');

    const trimmedResetEmail = resetEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedResetEmail)) {
      setError('Please enter a valid email address.');
      return;
    }

    setSubmitting(true);
    try {
      await requestPasswordReset(trimmedResetEmail);
      setSuccessMsg(
        'If an account exists for that email, a password reset link has been sent.'
      );
    } catch (err) {
      setError(err?.message || 'Unable to send password reset email.');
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
          {/* NGO Green Header */}
          <div className="bg-gradient-to-r from-ngo-600 to-ngo-700 px-8 py-6 text-white">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/15 text-white backdrop-blur">
                <HeartHandshake className="h-6 w-6" />
              </div>
              <div>
                <span className="block text-[11px] font-semibold uppercase tracking-wider text-ngo-100">
                  Donor &amp; Volunteer Access
                </span>
                <h1 className="text-xl font-bold tracking-tight">User Login</h1>
              </div>
            </div>
            <p className="mt-2.5 text-xs leading-relaxed text-ngo-50">
              Sign in to access your User Dashboard, submit donations, or register as a community
              volunteer.
            </p>
          </div>

          <div className="p-8">
            {!isSupabaseConfigured && (
              <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <span>
                  Configure <code className="font-semibold">.env.local</code> with your Supabase
                  project credentials to enable login.
                </span>
              </div>
            )}

            {error && (
              <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-800">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                <span>{error}</span>
              </div>
            )}

            {successMsg && (
              <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-ngo-200 bg-ngo-50 p-3.5 text-xs text-ngo-900">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-ngo-600" />
                <span>{successMsg}</span>
              </div>
            )}

            {!forgotMode ? (
              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label htmlFor="user-email" className="block text-xs font-semibold text-slate-700">
                    Email
                  </label>
                  <div className="relative mt-1.5">
                    <Mail className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                    <input
                      id="user-email"
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-2.5 pl-10 pr-3.5 text-sm text-slate-900 outline-none transition-colors focus:border-ngo-500 focus:bg-white focus:ring-2 focus:ring-ngo-500/20"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="user-password"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Password
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setError('');
                        setSuccessMsg('');
                        setResetEmail(email);
                        setForgotMode(true);
                      }}
                      className="text-xs font-semibold text-ngo-700 hover:underline"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <div className="relative mt-1.5">
                    <Lock className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                    <input
                      id="user-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-2.5 pl-10 pr-10 text-sm text-slate-900 outline-none transition-colors focus:border-ngo-500 focus:bg-white focus:ring-2 focus:ring-ngo-500/20"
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

                <button
                  type="submit"
                  disabled={submitting || !isSupabaseConfigured}
                  className="w-full rounded-xl bg-ngo-600 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-ngo-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {submitting ? 'Signing In...' : 'Login to User Dashboard'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleForgotPassword} className="space-y-4">
                <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <KeyRound className="h-4 w-4 text-ngo-600" />
                  Reset Your Password
                </div>
                <p className="text-xs text-slate-600">
                  Enter your registered email address to receive a password reset link.
                </p>

                <div>
                  <label
                    htmlFor="user-reset-email"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Email
                  </label>
                  <div className="relative mt-1.5">
                    <Mail className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                    <input
                      id="user-reset-email"
                      type="email"
                      required
                      value={resetEmail}
                      onChange={(e) => setResetEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-2.5 pl-10 pr-3.5 text-sm text-slate-900 outline-none focus:border-ngo-500 focus:bg-white focus:ring-2 focus:ring-ngo-500/20"
                    />
                  </div>
                </div>

                <div className="flex gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setError('');
                      setSuccessMsg('');
                      setForgotMode(false);
                    }}
                    className="flex-1 rounded-xl border border-slate-200 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Back to Login
                  </button>
                  <button
                    type="submit"
                    disabled={submitting || !isSupabaseConfigured}
                    className="flex-1 rounded-xl bg-ngo-600 py-2.5 text-xs font-semibold text-white hover:bg-ngo-700 disabled:opacity-60"
                  >
                    {submitting ? 'Sending...' : 'Send Reset Link'}
                  </button>
                </div>
              </form>
            )}

            <div className="mt-6 border-t border-slate-100 pt-4 text-center text-xs text-slate-500">
              New to SevaBridge?{' '}
              <Link to="/register" className="font-semibold text-ngo-700 hover:underline">
                Create an account
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
