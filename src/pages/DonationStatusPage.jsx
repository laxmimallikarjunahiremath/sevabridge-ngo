import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  HeartHandshake,
  Printer,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import {
  completeDemoTestDonation,
  fetchDonationReceipt,
  pollDonationPaymentStatus,
} from '../services/razorpayService';

const STATUS_META = {
  success: {
    title: 'Donation Successful!',
    subtitle: 'Your payment has been verified on the server and recorded in Supabase.',
    badge: 'bg-ngo-100 text-ngo-800 border-ngo-200',
    iconBg: 'bg-ngo-100 text-ngo-600',
    Icon: CheckCircle2,
  },
  failed: {
    title: 'Payment Failed',
    subtitle: 'The payment could not be completed. No funds were recorded as successful.',
    badge: 'bg-red-50 text-red-700 border-red-200',
    iconBg: 'bg-red-50 text-red-600',
    Icon: XCircle,
  },
  pending: {
    title: 'Payment Pending Verification',
    subtitle:
      'We are waiting for Razorpay webhook / gateway confirmation for this transaction.',
    badge: 'bg-amber-50 text-amber-800 border-amber-200',
    iconBg: 'bg-amber-50 text-amber-600',
    Icon: Clock,
  },
};

export default function DonationStatusPage({ expectedStatus = 'success' }) {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const donationId = searchParams.get('id');

  const [receipt, setReceipt] = useState(null);
  const [loading, setLoading] = useState(Boolean(donationId));
  const [checking, setChecking] = useState(false);
  const [simulating, setSimulating] = useState(false);
  const [error, setError] = useState('');

  const loadReceipt = useCallback(async () => {
    if (!donationId) {
      setLoading(false);
      return;
    }
    try {
      const data = await fetchDonationReceipt(donationId);
      setReceipt(data);
    } catch (err) {
      setError(err?.message || 'Unable to load donation receipt.');
    } finally {
      setLoading(false);
    }
  }, [donationId]);

  useEffect(() => {
    loadReceipt();
  }, [loadReceipt]);

  const handleRecheckStatus = useCallback(async () => {
    if (!donationId) return;
    setChecking(true);
    try {
      const res = await pollDonationPaymentStatus(donationId);
      await loadReceipt();
      if (res.status === 'success' && expectedStatus !== 'success') {
        navigate(`/donate/success?id=${encodeURIComponent(donationId)}`, { replace: true });
      } else if (res.status === 'failed' && expectedStatus !== 'failed') {
        navigate(`/donate/failed?id=${encodeURIComponent(donationId)}`, { replace: true });
      }
    } catch (err) {
      setError(err?.message || 'Unable to refresh payment status.');
    } finally {
      setChecking(false);
    }
  }, [donationId, expectedStatus, loadReceipt, navigate]);

  const handleCompleteDemoPending = async (newStatus) => {
    if (!donationId) return;
    setSimulating(true);
    setError('');
    try {
      await completeDemoTestDonation(donationId, newStatus);
      navigate(
        newStatus === 'success'
          ? `/donate/success?id=${encodeURIComponent(donationId)}`
          : `/donate/failed?id=${encodeURIComponent(donationId)}`,
        { replace: true }
      );
    } catch (err) {
      setError(err?.message || 'Unable to update simulated payment status.');
    } finally {
      setSimulating(false);
    }
  };

  // Auto-poll while on pending page
  useEffect(() => {
    if (expectedStatus !== 'pending' || !donationId) return undefined;
    const timer = setInterval(() => {
      handleRecheckStatus();
    }, 5000);
    return () => clearInterval(timer);
  }, [expectedStatus, donationId, handleRecheckStatus]);

  const resolvedStatus = receipt?.payment_status || expectedStatus;
  const meta = STATUS_META[resolvedStatus] || STATUS_META[expectedStatus] || STATUS_META.pending;
  const StatusIcon = meta.Icon;

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-800">
      <div className="print:hidden">
        <Navbar />
      </div>

      <main className="flex-1 px-4 py-12 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl">
          <div className="print:hidden mb-5">
            <Link
              to="/donate"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-ngo-700"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to Donation Page
            </Link>
          </div>

          <div className="card-surface overflow-hidden border-slate-200 p-6 sm:p-8">
            <div className="text-center">
              <div
                className={`mx-auto flex h-14 w-14 items-center justify-center rounded-2xl ${meta.iconBg}`}
              >
                <StatusIcon className="h-7 w-7" />
              </div>

              <span
                className={`mt-4 inline-flex rounded-full border px-3 py-1 text-xs font-bold uppercase tracking-wider ${meta.badge}`}
              >
                {resolvedStatus}
              </span>

              <h1 className="mt-3 text-2xl font-extrabold text-slate-900">{meta.title}</h1>
              <p className="mt-1.5 text-sm text-slate-600">{meta.subtitle}</p>
            </div>

            {error && (
              <div className="mt-5 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-800">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                <span>{error}</span>
              </div>
            )}

            {/* Printable Donation Receipt */}
            {loading ? (
              <div className="mt-8 rounded-2xl border border-slate-100 bg-slate-50 p-8 text-center text-xs text-slate-500">
                Loading verified transaction receipt...
              </div>
            ) : receipt ? (
              <div className="mt-8 rounded-2xl border border-slate-200 bg-slate-50/70 p-6">
                <div className="flex items-center justify-between border-b border-slate-200 pb-4">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-ngo-600 text-white">
                      <HeartHandshake className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="text-sm font-bold text-slate-900">SevaBridge NGO</p>
                      <p className="text-[11px] text-slate-500">Official Donation Receipt</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-slate-500">Amount</p>
                    <p className="text-xl font-extrabold text-ngo-700 tabular-nums">
                      ₹{Number(receipt.amount || 0).toLocaleString('en-IN')}
                    </p>
                  </div>
                </div>

                <dl className="mt-4 grid gap-3 text-xs sm:grid-cols-2">
                  <div>
                    <dt className="text-slate-500">Donor Name</dt>
                    <dd className="mt-0.5 font-semibold text-slate-900">{receipt.donor_name}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Purpose</dt>
                    <dd className="mt-0.5 font-semibold text-slate-900">{receipt.purpose}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Transaction ID</dt>
                    <dd className="mt-0.5 break-all font-mono font-semibold text-slate-900">
                      {receipt.transaction_id || receipt.razorpay_payment_id || 'Pending'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Donation ID</dt>
                    <dd className="mt-0.5 break-all font-mono text-slate-700">{receipt.id}</dd>
                  </div>
                  {receipt.razorpay_order_id && (
                    <div>
                      <dt className="text-slate-500">Razorpay Order ID</dt>
                      <dd className="mt-0.5 break-all font-mono text-slate-700">
                        {receipt.razorpay_order_id}
                      </dd>
                    </div>
                  )}
                  <div>
                    <dt className="text-slate-500">Date &amp; Time</dt>
                    <dd className="mt-0.5 font-semibold text-slate-900">
                      {new Date(receipt.paid_at || receipt.created_at).toLocaleString('en-IN')}
                    </dd>
                  </div>
                  {receipt.failure_reason && resolvedStatus === 'failed' && (
                    <div className="sm:col-span-2">
                      <dt className="text-red-600">Failure Reason</dt>
                      <dd className="mt-0.5 font-medium text-red-700">{receipt.failure_reason}</dd>
                    </div>
                  )}
                </dl>
              </div>
            ) : (
              <div className="mt-8 rounded-2xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
                No donation ID was provided in the URL.
              </div>
            )}

            {/* Action Buttons */}
            <div className="print:hidden mt-6 flex flex-wrap justify-center gap-3">
              {resolvedStatus === 'success' && receipt && (
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-2 rounded-xl bg-ngo-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-ngo-700"
                >
                  <Printer className="h-4 w-4" />
                  Print / Save Receipt
                </button>
              )}

              {resolvedStatus === 'pending' && donationId && (
                <>
                  {receipt?.donation_type === 'Test Mode UPI' ? (
                    <>
                      <button
                        type="button"
                        onClick={() => handleCompleteDemoPending('success')}
                        disabled={simulating}
                        className="inline-flex items-center gap-2 rounded-xl bg-ngo-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-ngo-700 disabled:opacity-60"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        {simulating ? 'Updating...' : 'Simulate Payment Success'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCompleteDemoPending('failed')}
                        disabled={simulating}
                        className="inline-flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-5 py-2.5 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-60"
                      >
                        <XCircle className="h-4 w-4" />
                        Simulate Payment Failed
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={handleRecheckStatus}
                      disabled={checking}
                      className="inline-flex items-center gap-2 rounded-xl bg-ngo-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-ngo-700 disabled:opacity-60"
                    >
                      <RefreshCw className={`h-4 w-4 ${checking ? 'animate-spin' : ''}`} />
                      {checking ? 'Checking...' : 'Check Payment Status'}
                    </button>
                  )}
                </>
              )}

              {resolvedStatus === 'failed' && (
                <Link
                  to="/donate"
                  className="inline-flex items-center gap-2 rounded-xl bg-ngo-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-ngo-700"
                >
                  Try Donating Again
                </Link>
              )}

              <Link
                to="/"
                className="inline-flex items-center rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Return Home
              </Link>
            </div>
          </div>
        </div>
      </main>

      <div className="print:hidden">
        <Footer />
      </div>
    </div>
  );
}
