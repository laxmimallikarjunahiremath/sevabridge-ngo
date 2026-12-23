import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Clock,
  FlaskConical,
  HeartHandshake,
  IndianRupee,
  Lock,
  Mail,
  Phone,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  User,
  XCircle,
} from 'lucide-react';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import Modal from '../components/Modal';
import UpiQrScannerCard from '../components/UpiQrScannerCard';
import { useAuth } from '../context/AuthContext';
import { getPaymentSettings } from '../services/paymentSettingsService';
import {
  createRazorpayOrder,
  createRazorpayQrCode,
  loadRazorpayCheckoutScript,
  pollDonationPaymentStatus,
  recordDemoTestDonation,
  recordFailedRazorpayPayment,
  verifyRazorpayPayment,
} from '../services/razorpayService';

const QUICK_AMOUNTS = [100, 200, 500, 1000];

export default function DonatePage() {
  const { user, profile } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    amount: '',
    donorName: '',
    donorEmail: '',
    donorPhone: '',
    purpose: 'Community Relief Fund',
  });

  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [generatingQr, setGeneratingQr] = useState(false);
  const [qrResult, setQrResult] = useState(null);
  const [paymentSettings, setPaymentSettings] = useState(null);
  const [gatewayStatus, setGatewayStatus] = useState({
    checked: false,
    razorpay_configured: false,
    supabase_admin_configured: false,
  });

  const [demoModalOpen, setDemoModalOpen] = useState(false);
  const [simulatingOutcome, setSimulatingOutcome] = useState('');
  const [error, setError] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  useEffect(() => {
    getPaymentSettings().then((settings) => {
      if (settings) setPaymentSettings(settings);
    });

    fetch('/api/razorpay/verify-payment?mode=status')
      .then((r) => (r.ok ? r.json() : null))
      .then((status) => {
        if (status) {
          setGatewayStatus({
            checked: true,
            razorpay_configured: Boolean(status.razorpay_configured),
            supabase_admin_configured: Boolean(status.supabase_admin_configured),
          });
        }
      })
      .catch(() => {
        setGatewayStatus({
          checked: true,
          razorpay_configured: false,
          supabase_admin_configured: false,
        });
      });
  }, []);

  useEffect(() => {
    if (profile || user) {
      setForm((prev) => ({
        ...prev,
        donorName: prev.donorName || profile?.full_name || '',
        donorEmail: prev.donorEmail || profile?.email || user?.email || '',
        donorPhone: prev.donorPhone || profile?.phone || '',
      }));
    }
  }, [profile, user]);

  // Poll Razorpay QR payment confirmation automatically every 5 seconds
  useEffect(() => {
    if (!qrResult?.qr_available || !qrResult?.donation_id) return undefined;

    const interval = setInterval(async () => {
      try {
        const res = await pollDonationPaymentStatus(qrResult.donation_id);
        if (res.status === 'success') {
          clearInterval(interval);
          navigate(`/donate/success?id=${encodeURIComponent(qrResult.donation_id)}`, {
            replace: true,
          });
        } else if (res.status === 'failed') {
          clearInterval(interval);
          navigate(`/donate/failed?id=${encodeURIComponent(qrResult.donation_id)}`, {
            replace: true,
          });
        }
      } catch {
        // Ignore transient polling error; next interval will retry
      }
    }, 5000);

    return () => clearInterval(interval);
  }, [qrResult, navigate]);

  const isRazorpayReady =
    gatewayStatus.razorpay_configured && gatewayStatus.supabase_admin_configured;

  const validateDonationInputs = () => {
    const numAmount = Number(form.amount);
    if (!form.amount || Number.isNaN(numAmount) || numAmount < 1) {
      return 'Please enter any donation amount of at least ₹1.';
    }
    if (form.donorName.trim().length < 2) {
      return 'Please enter your full name (at least 2 characters).';
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.donorEmail.trim())) {
      return 'Please enter a valid email address for your donation receipt.';
    }
    if (form.donorPhone.trim()) {
      const digits = form.donorPhone.replace(/\D/g, '');
      if (digits.length < 7 || digits.length > 15) {
        return 'Phone number should contain 7 to 15 digits (or leave it blank).';
      }
    }
    return '';
  };

  const handleCheckoutDonate = async (e) => {
    e.preventDefault();
    setError('');
    setInfoMsg('');

    const validationError = validateDonationInputs();
    if (validationError) {
      setError(validationError);
      return;
    }

    // Option 2: No Razorpay merchant account / PAN needed -> open Test Mode Payment Simulator
    if (!isRazorpayReady) {
      setDemoModalOpen(true);
      return;
    }

    setSubmittingOrder(true);
    try {
      await loadRazorpayCheckoutScript();

      const order = await createRazorpayOrder({
        amount: Number(form.amount),
        donorName: form.donorName.trim(),
        donorEmail: form.donorEmail.trim().toLowerCase(),
        donorPhone: form.donorPhone.trim(),
        purpose: form.purpose.trim() || 'Community Relief Fund',
        userId: user?.id || null,
      });

      const options = {
        key: order.key_id,
        amount: order.amount_paise,
        currency: order.currency,
        name: 'SevaBridge NGO',
        description: form.purpose.trim() || 'Community Relief Fund',
        order_id: order.order_id,
        prefill: {
          name: form.donorName.trim(),
          email: form.donorEmail.trim().toLowerCase(),
          ...(form.donorPhone.trim() ? { contact: form.donorPhone.trim() } : {}),
        },
        notes: {
          donation_id: order.donation_id,
          purpose: form.purpose.trim() || 'Community Relief Fund',
        },
        theme: {
          color: '#16a34a',
        },
        handler: async (response) => {
          try {
            const verifyRes = await verifyRazorpayPayment({
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
              donation_id: order.donation_id,
            });

            if (verifyRes.status === 'success') {
              navigate(`/donate/success?id=${encodeURIComponent(order.donation_id)}`);
            } else if (verifyRes.status === 'failed') {
              navigate(`/donate/failed?id=${encodeURIComponent(order.donation_id)}`);
            } else {
              navigate(`/donate/pending?id=${encodeURIComponent(order.donation_id)}`);
            }
          } catch (verifyErr) {
            setError(verifyErr?.message || 'Server payment verification failed.');
            navigate(`/donate/pending?id=${encodeURIComponent(order.donation_id)}`);
          }
        },
        modal: {
          ondismiss: () => {
            setInfoMsg(
              `Checkout closed before completion. Order ${order.order_id} is currently pending—you can retry or check its status.`
            );
          },
        },
      };

      const rzp = new window.Razorpay(options);

      rzp.on('payment.failed', async (response) => {
        try {
          await recordFailedRazorpayPayment({
            donation_id: order.donation_id,
            razorpay_order_id: response?.error?.metadata?.order_id || order.order_id,
            razorpay_payment_id: response?.error?.metadata?.payment_id || null,
            error_description: response?.error?.description || 'Razorpay payment failed.',
          });
        } catch {
          // Even if logging fails, navigate donor to failed screen
        }
        navigate(`/donate/failed?id=${encodeURIComponent(order.donation_id)}`);
      });

      rzp.open();
    } catch (err) {
      setError(err?.message || 'Unable to start Razorpay donation checkout.');
    } finally {
      setSubmittingOrder(false);
    }
  };

  const handleSimulateOutcome = async (outcome) => {
    setSimulatingOutcome(outcome);
    setError('');
    try {
      const res = await recordDemoTestDonation({
        amount: Number(form.amount),
        donorName: form.donorName,
        donorEmail: form.donorEmail,
        donorPhone: form.donorPhone,
        purpose: form.purpose,
        outcome,
      });

      setDemoModalOpen(false);
      if (res.status === 'success') {
        navigate(`/donate/success?id=${encodeURIComponent(res.donation_id)}`);
      } else if (res.status === 'failed') {
        navigate(`/donate/failed?id=${encodeURIComponent(res.donation_id)}`);
      } else {
        navigate(`/donate/pending?id=${encodeURIComponent(res.donation_id)}`);
      }
    } catch (err) {
      setError(
        err?.message ||
          'Unable to save simulated test donation. Ensure SQL migration 009_demo_test_simulator.sql has been run in Supabase.'
      );
      setDemoModalOpen(false);
    } finally {
      setSimulatingOutcome('');
    }
  };

  const handleGenerateQr = async () => {
    setError('');
    setInfoMsg('');

    const validationError = validateDonationInputs();
    if (validationError) {
      setError(validationError);
      return;
    }

    setGeneratingQr(true);
    try {
      const qrData = await createRazorpayQrCode({
        amount: Number(form.amount),
        donorName: form.donorName.trim(),
        donorEmail: form.donorEmail.trim().toLowerCase(),
        donorPhone: form.donorPhone.trim(),
        purpose: form.purpose.trim() || 'Community Relief Fund',
        userId: user?.id || null,
      });
      setQrResult(qrData);
    } catch (err) {
      setError(err?.message || 'Unable to request official Razorpay UPI QR code.');
    } finally {
      setGeneratingQr(false);
    }
  };

  const handleManualQrCheck = async () => {
    if (!qrResult?.donation_id) return;
    setError('');
    try {
      const res = await pollDonationPaymentStatus(qrResult.donation_id);
      if (res.status === 'success') {
        navigate(`/donate/success?id=${encodeURIComponent(qrResult.donation_id)}`);
      } else if (res.status === 'failed') {
        navigate(`/donate/failed?id=${encodeURIComponent(qrResult.donation_id)}`);
      } else {
        setInfoMsg('Payment is still pending confirmation from Razorpay.');
      }
    } catch (err) {
      setError(err?.message || 'Unable to check QR payment status.');
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-800">
      <Navbar />

      <main className="flex-1 px-4 py-10 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-5xl">
          {/* NGO Brand Banner */}
          <div className="rounded-3xl border border-ngo-200 bg-gradient-to-r from-ngo-600 to-ngo-700 p-6 text-white shadow-md sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15 backdrop-blur">
                  <HeartHandshake className="h-6 w-6" />
                </div>
                <div>
                  <span className="block text-[11px] font-semibold uppercase tracking-wider text-ngo-100">
                    Verified NGO Contributions
                  </span>
                  <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
                    Donate to SevaBridge NGO
                  </h1>
                </div>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3.5 py-1.5 text-xs font-semibold text-white">
                <Lock className="h-3.5 w-3.5" />
                {isRazorpayReady
                  ? 'Razorpay Gateway Connected'
                  : 'Test Mode Simulator Active (No Real Money)'}
              </span>
            </div>
            <p className="mt-4 max-w-2xl text-sm leading-relaxed text-ngo-50">
              Every contribution—big or small—directly funds food rations, emergency medical aid,
              and student education kits. Choose any amount and receive an instant verified
              transaction receipt.
            </p>
          </div>

          {gatewayStatus.checked && !isRazorpayReady && (
            <div className="mt-6 flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs leading-relaxed text-amber-950">
              <FlaskConical className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
              <div>
                <p className="font-bold">
                  College Demo Test Mode Active (No Razorpay Merchant Account Required)
                </p>
                <p className="mt-1">
                  Because Razorpay API keys are not configured, clicking{' '}
                  <strong>Proceed to Donate</strong> opens the interactive{' '}
                  <strong>Test Mode UPI Simulator</strong> where you can test{' '}
                  <strong>Success</strong>, <strong>Pending</strong>, and <strong>Failed</strong>{' '}
                  payments directly in Supabase.
                </p>
              </div>
            </div>
          )}

          {error && (
            <div className="mt-6 flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
              <span>{error}</span>
            </div>
          )}

          {infoMsg && (
            <div className="mt-6 flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
              <span>{infoMsg}</span>
            </div>
          )}

          <div className="mt-8 grid gap-8 lg:grid-cols-12">
            {/* Left: Main Donation Form */}
            <div className="card-surface p-6 sm:p-8 lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    {isRazorpayReady ? 'Razorpay Test Checkout' : 'Donor Contribution Form'}
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Enter any amount in Indian Rupees (₹) and your contact details for the receipt.
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-[11px] font-bold text-amber-900">
                  <FlaskConical className="h-3.5 w-3.5" />
                  Test Mode
                </span>
              </div>

              <form onSubmit={handleCheckoutDonate} className="mt-6 space-y-5">
                {/* Custom Amount Input + Optional Quick Amount Buttons */}
                <div>
                  <label htmlFor="donate-amount" className="block text-xs font-semibold text-slate-700">
                    Donation Amount (₹ INR) *
                  </label>
                  <div className="relative mt-1.5">
                    <IndianRupee className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-ngo-600" />
                    <input
                      id="donate-amount"
                      type="number"
                      min="1"
                      step="1"
                      required
                      value={form.amount}
                      onChange={(e) => setForm((p) => ({ ...p, amount: e.target.value }))}
                      placeholder="Enter any amount (e.g. 250)"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-3 pl-10 pr-4 text-base font-bold text-slate-900 outline-none focus:border-ngo-500 focus:bg-white focus:ring-2 focus:ring-ngo-500/20"
                    />
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-medium text-slate-500">Quick select:</span>
                    {QUICK_AMOUNTS.map((amt) => {
                      const active = Number(form.amount) === amt;
                      return (
                        <button
                          key={amt}
                          type="button"
                          onClick={() => setForm((p) => ({ ...p, amount: String(amt) }))}
                          className={`rounded-xl border px-3.5 py-1.5 text-xs font-bold transition-all ${
                            active
                              ? 'border-ngo-600 bg-ngo-600 text-white shadow-sm'
                              : 'border-slate-200 bg-white text-slate-700 hover:border-ngo-300 hover:bg-ngo-50'
                          }`}
                        >
                          ₹{amt}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Donor Name */}
                <div>
                  <label htmlFor="donor-name" className="block text-xs font-semibold text-slate-700">
                    Donor Name *
                  </label>
                  <div className="relative mt-1.5">
                    <User className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                    <input
                      id="donor-name"
                      type="text"
                      required
                      value={form.donorName}
                      onChange={(e) => setForm((p) => ({ ...p, donorName: e.target.value }))}
                      placeholder="Full Name"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-2.5 pl-10 pr-3.5 text-sm text-slate-900 outline-none focus:border-ngo-500 focus:bg-white focus:ring-2 focus:ring-ngo-500/20"
                    />
                  </div>
                </div>

                {/* Donor Email & Optional Phone */}
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="donor-email"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Donor Email *
                    </label>
                    <div className="relative mt-1.5">
                      <Mail className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                      <input
                        id="donor-email"
                        type="email"
                        required
                        value={form.donorEmail}
                        onChange={(e) => setForm((p) => ({ ...p, donorEmail: e.target.value }))}
                        placeholder="you@example.com"
                        className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-2.5 pl-10 pr-3.5 text-sm text-slate-900 outline-none focus:border-ngo-500 focus:bg-white focus:ring-2 focus:ring-ngo-500/20"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="donor-phone"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Donor Phone (Optional)
                    </label>
                    <div className="relative mt-1.5">
                      <Phone className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                      <input
                        id="donor-phone"
                        type="tel"
                        value={form.donorPhone}
                        onChange={(e) => setForm((p) => ({ ...p, donorPhone: e.target.value }))}
                        placeholder="10-digit mobile"
                        className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-2.5 pl-10 pr-3.5 text-sm text-slate-900 outline-none focus:border-ngo-500 focus:bg-white focus:ring-2 focus:ring-ngo-500/20"
                      />
                    </div>
                  </div>
                </div>

                {/* Purpose */}
                <div>
                  <label
                    htmlFor="donate-purpose"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Donation Purpose
                  </label>
                  <input
                    id="donate-purpose"
                    type="text"
                    value={form.purpose}
                    onChange={(e) => setForm((p) => ({ ...p, purpose: e.target.value }))}
                    placeholder="Community Relief Fund"
                    className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-ngo-500 focus:bg-white focus:ring-2 focus:ring-ngo-500/20"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submittingOrder}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-ngo-600 py-3.5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-ngo-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {submittingOrder
                    ? 'Creating Secure Order...'
                    : isRazorpayReady
                    ? 'Proceed to Donate'
                    : 'Proceed to Donate (Test Mode Simulator)'}
                  <ArrowRight className="h-4 w-4" />
                </button>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                  <span className="inline-flex items-center gap-1">
                    <ShieldCheck className="h-3.5 w-3.5 text-ngo-600" />
                    {isRazorpayReady
                      ? 'Server-side HMAC signature & webhook verification'
                      : 'Saves directly to Supabase PostgreSQL'}
                  </span>
                  <span>Supports UPI Test Simulation &amp; Receipts</span>
                </div>
              </form>
            </div>

            {/* Right: Dedicated UPI QR Section (Razorpay QR if active, else Demo QR Preview) */}
            <div className="space-y-6 lg:col-span-5">
              {isRazorpayReady ? (
                <div className="card-surface p-6">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-ngo-50 text-ngo-600">
                      <QrCode className="h-5 w-5" />
                    </div>
                    <div>
                      <h2 className="text-base font-bold text-slate-900">
                        Direct Razorpay UPI QR Payment
                      </h2>
                      <p className="text-xs text-slate-500">
                        Separate from Razorpay Checkout &bull; requires QR-enabled account
                      </p>
                    </div>
                  </div>

                  <p className="mt-3 text-xs leading-relaxed text-slate-600">
                    Prefer scanning directly from GPay, PhonePe, Paytm, or BHIM? Enter your amount
                    and details on the left, then generate a live single-use Razorpay UPI QR code.
                  </p>

                  <button
                    type="button"
                    onClick={handleGenerateQr}
                    disabled={generatingQr}
                    className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-ngo-200 bg-ngo-50 py-2.5 text-xs font-bold text-ngo-800 transition-colors hover:bg-ngo-100 disabled:opacity-60"
                  >
                    <Smartphone className="h-4 w-4" />
                    {generatingQr
                      ? 'Requesting Razorpay QR...'
                      : 'Generate Official Razorpay UPI QR'}
                  </button>

                  {qrResult && qrResult.qr_available && (
                    <div className="mt-5 rounded-2xl border border-ngo-200 bg-ngo-50/40 p-4 text-center">
                      <p className="text-xs font-bold text-ngo-800">
                        Scan &amp; Pay ₹{Number(qrResult.amount).toLocaleString('en-IN')}
                      </p>
                      <div className="mx-auto mt-3 inline-block overflow-hidden rounded-2xl border border-slate-200 bg-white p-2 shadow-sm">
                        <img
                          src={qrResult.image_url}
                          alt="Official Razorpay UPI QR Code"
                          className="h-56 w-56 object-contain"
                        />
                      </div>

                      {qrResult.upi_id && (
                        <div className="mt-3">
                          <p className="text-[11px] text-slate-500">Associated Razorpay UPI ID:</p>
                          <code className="mt-1 inline-block rounded-lg border border-slate-200 bg-white px-3 py-1 text-xs font-bold text-slate-900">
                            {qrResult.upi_id}
                          </code>
                        </div>
                      )}

                      <p className="mt-3 text-[11px] text-slate-500">
                        Waiting for Razorpay payment confirmation... (auto-checks every 5s)
                      </p>

                      <div className="mt-3 flex flex-wrap justify-center gap-2">
                        <button
                          type="button"
                          onClick={handleManualQrCheck}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-ngo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-ngo-700"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          Check Payment Status
                        </button>
                        <Link
                          to={`/donate/pending?id=${encodeURIComponent(qrResult.donation_id)}`}
                          className="inline-flex items-center rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          View Pending Page
                        </Link>
                      </div>
                    </div>
                  )}

                  {qrResult && !qrResult.qr_available && (
                    <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs leading-relaxed text-amber-900">
                      <p className="font-bold">Official Razorpay QR Not Available</p>
                      <p className="mt-1">{qrResult.message}</p>
                    </div>
                  )}
                </div>
              ) : (
                <div className="card-surface p-6">
                  <div className="mb-4 flex items-center gap-2.5">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-ngo-50 text-ngo-600">
                      <QrCode className="h-5 w-5" />
                    </div>
                    <div>
                      <h2 className="text-base font-bold text-slate-900">UPI QR Scanner</h2>
                      <p className="text-xs text-slate-500">
                        Demo QR Preview &amp; Registered UPI Display
                      </p>
                    </div>
                  </div>
                  <UpiQrScannerCard
                    compact
                    allowDemoPreview
                    paymentSettings={paymentSettings}
                    amount={form.amount}
                    purpose={form.purpose}
                  />
                </div>
              )}

              <div className="card-surface space-y-2 p-5 text-xs text-slate-600">
                <p className="flex items-center gap-2 font-bold text-slate-900">
                  <CheckCircle2 className="h-4 w-4 text-ngo-600" />
                  Verified Transaction Ledger
                </p>
                <p className="leading-relaxed">
                  Only payments marked <code className="font-semibold">success</code> in Supabase
                  are counted toward SevaBridge&apos;s verified donation totals on the Admin
                  Dashboard.
                </p>
              </div>
            </div>
          </div>
        </div>
      </main>

      <Footer />

      {/* Test Mode Payment Simulator Modal (No Razorpay Account Needed) */}
      <Modal
        open={demoModalOpen}
        onClose={() => !simulatingOutcome && setDemoModalOpen(false)}
        title="Test Mode UPI Payment Simulator"
        subtitle="Simulated College Project Demo — No Real Money Charged"
      >
        <div className="space-y-4">
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
            <strong>Test Mode Notice:</strong> This simulator creates real database records in
            Supabase marked as <code className="font-semibold">Test Mode UPI</code> so you can
            demonstrate <strong>Success</strong>, <strong>Pending</strong>, and{' '}
            <strong>Failed</strong> payment flows without needing a Razorpay PAN account.
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-500">Donor:</span>
              <strong className="text-slate-900">{form.donorName}</strong>
            </div>
            <div className="mt-1 flex justify-between">
              <span className="text-slate-500">Email:</span>
              <span className="text-slate-700">{form.donorEmail}</span>
            </div>
            <div className="mt-1 flex justify-between">
              <span className="text-slate-500">Purpose:</span>
              <span className="text-slate-700">{form.purpose || 'Community Relief Fund'}</span>
            </div>
            <div className="mt-2 flex justify-between border-t border-slate-200 pt-2 text-sm">
              <span className="font-semibold text-slate-700">Donation Amount:</span>
              <strong className="text-ngo-700 tabular-nums">
                ₹{Number(form.amount || 0).toLocaleString('en-IN')}
              </strong>
            </div>
          </div>

          <UpiQrScannerCard
            compact
            allowDemoPreview
            paymentSettings={paymentSettings}
            amount={form.amount}
            purpose={form.purpose}
          />

          <div className="space-y-2.5 pt-1">
            <p className="text-xs font-bold text-slate-700">Choose Simulated Payment Outcome:</p>
            <button
              type="button"
              disabled={Boolean(simulatingOutcome)}
              onClick={() => handleSimulateOutcome('success')}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-ngo-600 py-3 text-xs font-bold text-white shadow-sm hover:bg-ngo-700 disabled:opacity-60"
            >
              <CheckCircle2 className="h-4 w-4" />
              {simulatingOutcome === 'success'
                ? 'Recording Verified Test Payment...'
                : 'Simulate Successful UPI Payment'}
            </button>

            <div className="grid gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                disabled={Boolean(simulatingOutcome)}
                onClick={() => handleSimulateOutcome('pending')}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 py-2.5 text-xs font-bold text-amber-900 hover:bg-amber-100 disabled:opacity-60"
              >
                <Clock className="h-4 w-4" />
                {simulatingOutcome === 'pending' ? 'Saving...' : 'Simulate Pending'}
              </button>

              <button
                type="button"
                disabled={Boolean(simulatingOutcome)}
                onClick={() => handleSimulateOutcome('failed')}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50 py-2.5 text-xs font-bold text-red-700 hover:bg-red-100 disabled:opacity-60"
              >
                <XCircle className="h-4 w-4" />
                {simulatingOutcome === 'failed' ? 'Saving...' : 'Simulate Failed'}
              </button>
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
}
