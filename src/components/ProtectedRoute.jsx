import { Link, Navigate, useLocation } from 'react-router-dom';
import { ShieldAlert, ArrowLeft } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function ProtectedRoute({
  children,
  requireAdmin = false,
  requireStandardUser = false,
}) {
  const { user, profile, loading, isAdmin, signOut } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="flex flex-col items-center gap-3">
          <div className="h-9 w-9 animate-spin rounded-full border-4 border-ngo-200 border-t-ngo-600" />
          <p className="text-sm font-medium text-slate-600">Verifying session...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <Navigate
        to={requireAdmin ? '/admin/login' : '/login'}
        state={{ from: location }}
        replace
      />
    );
  }

  if (requireAdmin && !isAdmin) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-red-50 text-red-600">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-xl font-bold text-slate-900">Administrator Access Required</h1>
          <p className="mt-2 text-sm text-slate-600">
            Signed in as <span className="font-semibold">{profile?.email || user.email}</span>{' '}
            (role:{' '}
            <code className="rounded bg-slate-100 px-1.5 py-0.5">{profile?.role || 'user'}</code>).
            Only accounts verified as <code className="rounded bg-slate-100 px-1.5 py-0.5">admin</code>{' '}
            in the database can access admin routes.
          </p>
          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
            <Link
              to="/user/dashboard"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-ngo-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-ngo-700"
            >
              Go to User Dashboard
            </Link>
            <button
              type="button"
              onClick={signOut}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50"
            >
              <ArrowLeft className="h-4 w-4" />
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (requireStandardUser && isAdmin) {
    return <Navigate to="/admin/dashboard" replace />;
  }

  return children;
}
