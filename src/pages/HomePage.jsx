import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  Boxes,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Compass,
  HandHeart,
  HeartHandshake,
  Home,
  Mail,
  MapPin,
  PackageCheck,
  Phone,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  Target,
  UserCheck,
  Users,
  Utensils,
  Wallet,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import ImpactStatCard from '../components/ImpactStatCard';
import UpiQrScannerCard from '../components/UpiQrScannerCard';
import { fetchPublicImpactStats } from '../services/publicStatsService';
import { getPaymentSettings } from '../services/paymentSettingsService';
import { useAuth } from '../context/AuthContext';

const WORKFLOW_STEPS = [
  {
    step: '01',
    icon: UserCheck,
    title: 'Register & Choose Role',
    description:
      'Donors and volunteers create a verified account backed by Supabase Auth and role-based profiles.',
  },
  {
    step: '02',
    icon: Wallet,
    title: 'Donate Funds or Resources',
    description:
      'Log monetary, recurring, or in-kind supply pledges with payment references and clear relief purposes.',
  },
  {
    step: '03',
    icon: Boxes,
    title: 'Live Inventory Tracking',
    description:
      'Coordinators inspect warehouse quantities, item conditions, and low-stock thresholds in real time.',
  },
  {
    step: '04',
    icon: PackageCheck,
    title: 'Verified Field Distribution',
    description:
      'Every dispatch atomically updates stock in PostgreSQL and appears on transparent impact reports.',
  },
];

const RESOURCE_CATEGORIES = [
  { icon: Utensils, label: 'Food & Water', detail: 'Dry rations, grains, clean water bottles' },
  { icon: Stethoscope, label: 'Medical Aid', detail: 'First-aid kits, hygiene packs, medicines' },
  { icon: BookOpen, label: 'Education', detail: 'Notebooks, school bags, stationery kits' },
  { icon: Home, label: 'Shelter & Clothing', detail: 'Blankets, tarpaulins, seasonal wear' },
];

function formatCurrencyINR(amount) {
  const numeric = Number(amount) || 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(numeric);
}

export default function HomePage() {
  const { user, isAdmin } = useAuth();
  const { hash } = useLocation();

  const [statsState, setStatsState] = useState({
    loading: true,
    configured: false,
    error: null,
    data: {
      total_monetary_amount: 0,
      total_donations_count: 0,
      active_volunteers_count: 0,
      total_donors_count: 0,
      total_resource_units: 0,
      total_allocations_count: 0,
      resource_breakdown: [],
      recent_campaigns: [],
    },
  });

  const [paymentSettings, setPaymentSettings] = useState(null);

  const loadImpactStats = useCallback(async () => {
    setStatsState((prev) => ({ ...prev, loading: true, error: null }));
    const [result, paySettings] = await Promise.all([
      fetchPublicImpactStats(),
      getPaymentSettings(),
    ]);
    setPaymentSettings(paySettings);
    setStatsState({
      loading: false,
      configured: result.configured,
      error: result.error,
      data: result.data,
    });
  }, []);

  useEffect(() => {
    loadImpactStats();
  }, [loadImpactStats]);

  // Smooth scroll to section when navigating from /menu (e.g. /#about or /#contact)
  useEffect(() => {
    if (!hash) return;
    const targetId = hash.slice(1);
    const el = document.getElementById(targetId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [hash]);

  const { loading, configured, error, data } = statsState;
  const primaryPortalRoute = user ? (isAdmin ? '/admin/dashboard' : '/user/dashboard') : '/register';

  return (
    <div id="top" className="flex min-h-screen flex-col bg-slate-50 text-slate-800">
      <Navbar />

      <main className="flex-1">
        {/* 1. HERO SECTION WITH NGO-RELATED IMAGE */}
        <section className="relative overflow-hidden border-b border-slate-200/80 bg-white">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-[28rem] bg-gradient-to-b from-ngo-50/90 via-ngo-50/30 to-transparent"
          />
          <div className="relative mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8 lg:py-24">
            <div className="grid items-center gap-12 lg:grid-cols-12">
              <div className="animate-fade-up lg:col-span-6">
                <span className="inline-flex items-center gap-2 rounded-full border border-ngo-200 bg-ngo-50 px-3.5 py-1.5 text-xs font-semibold text-ngo-800">
                  <Sparkles className="h-3.5 w-3.5 text-ngo-600" />
                  Transparent Community Relief Platform
                </span>

                <h1 className="mt-5 text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl lg:leading-[1.12]">
                  Empowering Communities With{' '}
                  <span className="text-ngo-600">Accountable Aid &amp; Action</span>
                </h1>

                <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600 sm:text-lg">
                  SevaBridge NGO connects compassionate donors, dedicated volunteers, and real-time
                  warehouse inventory so every rupee and relief kit reaches families who need it
                  most.
                </p>

                <div className="mt-8 flex flex-wrap items-center gap-4">
                  <Link
                    to="/donate"
                    className="inline-flex items-center gap-2 rounded-xl bg-ngo-600 px-6 py-3.5 text-sm font-semibold text-white shadow-sm transition-all duration-200 hover:bg-ngo-700 hover:shadow-md"
                  >
                    Donate Now
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    to={primaryPortalRoute}
                    className="inline-flex items-center gap-2 rounded-xl border border-ngo-200 bg-ngo-50 px-6 py-3.5 text-sm font-semibold text-ngo-800 shadow-sm transition-all duration-200 hover:bg-ngo-100"
                  >
                    {user
                      ? isAdmin
                        ? 'Open Admin Dashboard'
                        : 'Go to My Portal'
                      : 'Register / Sign In'}
                  </Link>
                  <a
                    href="#how-it-works"
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-3.5 text-sm font-semibold text-slate-700 shadow-sm transition-all duration-200 hover:border-ngo-300 hover:bg-ngo-50/50 hover:text-ngo-800"
                  >
                    How It Works
                  </a>
                </div>

                <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-medium text-slate-500">
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4 text-ngo-600" />
                    Verified PostgreSQL Ledger
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4 text-ngo-600" />
                    Real-Time Inventory Tracking
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4 text-ngo-600" />
                    Role-Protected Access
                  </span>
                </div>
              </div>

              {/* Hero Right Image Card */}
              <div className="lg:col-span-6">
                <div className="relative">
                  <div className="overflow-hidden rounded-3xl border border-ngo-100 bg-white p-2 shadow-xl shadow-ngo-900/5">
                    <img
                      src="/images/ngo-hero.jpg"
                      alt="SevaBridge NGO volunteers organizing food rations, water bottles, and school supplies at a community relief center"
                      className="h-[320px] w-full rounded-2xl object-cover sm:h-[420px]"
                    />
                  </div>

                  {/* Floating Live Database Status Pill */}
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/90 bg-white/95 px-5 py-3.5 shadow-md backdrop-blur sm:absolute sm:-bottom-6 sm:left-6 sm:right-6 sm:mt-0">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-ngo-50 text-ngo-600">
                        <ShieldCheck className="h-5 w-5" />
                      </div>
                      <div>
                        <p className="text-xs font-bold text-slate-900">
                          Live Database Transparency
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {configured && !error
                            ? 'Streaming verified records from Supabase'
                            : 'Ready for .env.local Supabase credentials'}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={loadImpactStats}
                      disabled={loading}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-ngo-50 px-3 py-1.5 text-xs font-semibold text-ngo-800 transition-colors hover:bg-ngo-100 disabled:opacity-60"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                      Sync Live Stats
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 2. ABOUT OUR NGO + LIVE METRICS */}
        <section id="about" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
          <div className="grid gap-10 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-5">
              <span className="text-xs font-bold uppercase tracking-wider text-ngo-700">
                About Our NGO
              </span>
              <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
                Built on Community Service, Powered by Digital Accountability
              </h2>
              <p className="mt-4 text-sm leading-relaxed text-slate-600 sm:text-base">
                SevaBridge NGO began as an engineering college community outreach initiative to
                solve a critical gap in local charity work: donors often want to help, and
                volunteers are ready to serve, but disconnected spreadsheets make tracking funds and
                relief supplies difficult.
              </p>
              <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-base">
                Our unified platform connects every donor profile, monetary contribution, warehouse
                inventory item, and field distribution in a single relational database.
              </p>

              <div className="mt-6 flex flex-wrap gap-3">
                <Link
                  to="/login"
                  className="inline-flex items-center gap-2 rounded-xl bg-ngo-600 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-ngo-700"
                >
                  User Login
                </Link>
                <Link
                  to="/admin/login"
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 transition-colors hover:border-ngo-300 hover:text-ngo-800"
                >
                  Admin Portal
                </Link>
              </div>
            </div>

            {/* 4 Live KPI Cards */}
            <div className="grid gap-5 sm:grid-cols-2 lg:col-span-7">
              <ImpactStatCard
                icon={HeartHandshake}
                label="Monetary Contributions"
                value={formatCurrencyINR(data.total_monetary_amount)}
                helperText={`${data.total_donations_count} live donation record(s)`}
                loading={loading}
              />
              <ImpactStatCard
                icon={Users}
                label="Registered Volunteers"
                value={data.active_volunteers_count}
                helperText="Active community volunteers"
                loading={loading}
              />
              <ImpactStatCard
                icon={HandHeart}
                label="Registered Donors"
                value={data.total_donors_count}
                helperText="Verified individual & org donors"
                loading={loading}
              />
              <ImpactStatCard
                icon={Boxes}
                label="Inventory Units"
                value={data.total_resource_units}
                helperText={`${data.total_allocations_count} field distribution(s)`}
                loading={loading}
              />
            </div>
          </div>
        </section>

        {/* 3. OUR MISSION AND VISION */}
        <section id="mission-vision" className="border-y border-slate-200/80 bg-white py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mx-auto max-w-2xl text-center">
              <span className="text-xs font-bold uppercase tracking-wider text-ngo-700">
                Purpose &amp; Direction
              </span>
              <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
                Our Mission &amp; Vision
              </h2>
              <p className="mt-3 text-sm text-slate-600 sm:text-base">
                Guiding every relief drive, volunteer deployment, and resource allocation.
              </p>
            </div>

            <div className="mt-10 grid gap-6 md:grid-cols-2">
              <div className="card-surface-hover border-ngo-100 bg-gradient-to-br from-white to-ngo-50/40 p-8">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-ngo-600 text-white shadow-sm">
                  <Target className="h-6 w-6" />
                </div>
                <h3 className="mt-5 text-xl font-bold text-slate-900">Our Mission</h3>
                <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-base">
                  To bridge the gap between surplus generosity and urgent community needs by
                  providing a transparent, verifiable, and easy-to-use digital backbone for
                  collecting funds, managing essential supplies, and mobilizing trained volunteers.
                </p>
              </div>

              <div className="card-surface-hover border-ngo-100 bg-gradient-to-br from-white to-ngo-50/40 p-8">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-ngo-600 text-white shadow-sm">
                  <Compass className="h-6 w-6" />
                </div>
                <h3 className="mt-5 text-xl font-bold text-slate-900">Our Vision</h3>
                <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-base">
                  A resilient society where grassroots NGOs operate with institutional clarity—where
                  every donor sees real-time community impact, zero relief supplies go to waste, and
                  help arrives swiftly whenever communities face hardship.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* 4. HOW OUR DONATION SYSTEM WORKS */}
        <section id="how-it-works" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <span className="text-xs font-bold uppercase tracking-wider text-ngo-700">
              End-to-End Workflow
            </span>
            <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
              How Our Donation System Works
            </h2>
            <p className="mt-3 text-sm text-slate-600 sm:text-base">
              Four clear steps from initial pledge to audited community delivery.
            </p>
          </div>

          <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {WORKFLOW_STEPS.map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.step} className="card-surface-hover relative p-6">
                  <div className="flex items-center justify-between">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-ngo-50 text-ngo-600">
                      <Icon className="h-5 w-5" />
                    </div>
                    <span className="text-2xl font-extrabold text-ngo-200">{item.step}</span>
                  </div>
                  <h3 className="mt-5 text-base font-bold text-slate-900">{item.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">{item.description}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* 5. BECOME A VOLUNTEER & 6. DONATE MONEY */}
        <section className="border-y border-slate-200/80 bg-white py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="grid gap-8 lg:grid-cols-2">
              {/* 5. Become a Volunteer */}
              <div
                id="volunteer"
                className="flex flex-col justify-between rounded-3xl border border-ngo-200 bg-gradient-to-br from-ngo-600 to-ngo-800 p-8 text-white shadow-md"
              >
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-ngo-50">
                    <Users className="h-3.5 w-3.5" />
                    Volunteer Force
                  </span>
                  <h2 className="mt-4 text-2xl font-extrabold sm:text-3xl">Become a Volunteer</h2>
                  <p className="mt-3 text-sm leading-relaxed text-ngo-50/90 sm:text-base">
                    Lend your time and skills to relief packing, medical camps, student mentoring,
                    and neighborhood distribution drives. Your profile and skills are stored safely
                    in our volunteer roster.
                  </p>

                  <ul className="mt-5 space-y-2 text-sm text-ngo-50">
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-ngo-200" />
                      Flexible weekend and drive-based coordination
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-ngo-200" />
                      Skill matching for logistics, teaching &amp; first aid
                    </li>
                  </ul>
                </div>

                <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-white/15 pt-6">
                  <div>
                    <p className="text-xs text-ngo-100">Registered Volunteers</p>
                    <p className="text-2xl font-extrabold tabular-nums">
                      {loading ? '...' : data.active_volunteers_count}
                    </p>
                  </div>
                  <Link
                    to={user ? '/user/dashboard' : '/register'}
                    className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-bold text-ngo-800 shadow-sm transition-transform duration-200 hover:-translate-y-0.5 hover:bg-ngo-50"
                  >
                    {user ? 'Update Volunteer Profile' : 'Register as Volunteer'}
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </div>

              {/* 6. Donate Money */}
              <div
                id="donate-money"
                className="card-surface flex flex-col justify-between border-slate-200 p-8"
              >
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-ngo-50 px-3 py-1 text-xs font-semibold text-ngo-800">
                    <Wallet className="h-3.5 w-3.5 text-ngo-600" />
                    Financial Support
                  </span>
                  <h2 className="mt-4 text-2xl font-extrabold text-slate-900 sm:text-3xl">
                    Donate Money
                  </h2>
                  <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-base">
                    Fund emergency food rations, medical clinics, and student scholarships. Every
                    monetary or recurring contribution is logged with a payment reference and
                    purpose.
                  </p>

                  <div className="mt-5">
                    <UpiQrScannerCard compact paymentSettings={paymentSettings} />
                  </div>

                  <div className="mt-5 space-y-2.5">
                    {data.recent_campaigns && data.recent_campaigns.length > 0 ? (
                      data.recent_campaigns.slice(0, 3).map((camp) => (
                        <div
                          key={`${camp.campaign}-${camp.category}`}
                          className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-4 py-2.5 text-xs"
                        >
                          <span className="font-semibold text-slate-800">{camp.campaign}</span>
                          <span className="font-bold text-ngo-700 tabular-nums">
                            {formatCurrencyINR(camp.raised_amount)}
                          </span>
                        </div>
                      ))
                    ) : (
                      <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-4 text-xs text-slate-500">
                        Live purpose totals appear automatically once donations are submitted.
                      </div>
                    )}
                  </div>
                </div>

                <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-6">
                  <div>
                    <p className="text-xs text-slate-500">Total Monetary Funds</p>
                    <p className="text-2xl font-extrabold text-ngo-700 tabular-nums">
                      {loading ? '...' : formatCurrencyINR(data.total_monetary_amount)}
                    </p>
                  </div>
                  <Link
                    to="/donate"
                    className="inline-flex items-center gap-2 rounded-xl bg-ngo-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-ngo-700"
                  >
                    Donate via Razorpay / UPI
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 7. DONATE RESOURCES */}
        <section id="donate-resources" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-5">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-ngo-50 px-3 py-1 text-xs font-semibold text-ngo-800">
                <ClipboardCheck className="h-3.5 w-3.5 text-ngo-600" />
                In-Kind Contributions
              </span>
              <h2 className="mt-3 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
                Donate Essential Resources
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-base">
                Contribute physical supplies—dry rations, medicines, school kits, clean clothing, or
                shelter gear. Our inventory system tracks item condition and quantities up to the
                moment of delivery.
              </p>

              <div className="mt-6 grid gap-3 sm:grid-cols-2">
                {RESOURCE_CATEGORIES.map((cat) => {
                  const Icon = cat.icon;
                  return (
                    <div
                      key={cat.label}
                      className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm"
                    >
                      <Icon className="h-5 w-5 text-ngo-600" />
                      <h3 className="mt-2 text-sm font-bold text-slate-900">{cat.label}</h3>
                      <p className="mt-1 text-xs text-slate-500">{cat.detail}</p>
                    </div>
                  );
                })}
              </div>

              <div className="mt-6">
                <Link
                  to={user ? (isAdmin ? '/admin/inventory' : '/user/dashboard') : '/register'}
                  className="inline-flex items-center gap-2 rounded-xl bg-ngo-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-ngo-700"
                >
                  {user && isAdmin ? 'Manage Warehouse Inventory' : 'Pledge Supplies'}
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>

            {/* Live Inventory Breakdown Chart */}
            <div className="card-surface p-6 lg:col-span-7">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Current Warehouse Stock by Category
                  </h3>
                  <p className="text-xs text-slate-500">
                    Real-time unit counts from <code className="font-medium">public.inventory</code>
                  </p>
                </div>
                <span className="rounded-lg bg-ngo-50 px-2.5 py-1 text-xs font-semibold text-ngo-700">
                  {data.total_resource_units} total units
                </span>
              </div>

              <div className="mt-6 h-72 w-full">
                {data.resource_breakdown && data.resource_breakdown.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={data.resource_breakdown}
                      margin={{ top: 8, right: 12, left: -12, bottom: 8 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis
                        dataKey="category"
                        tick={{ fill: '#475569', fontSize: 12 }}
                        axisLine={{ stroke: '#cbd5e1' }}
                      />
                      <YAxis
                        tick={{ fill: '#475569', fontSize: 12 }}
                        axisLine={{ stroke: '#cbd5e1' }}
                      />
                      <Tooltip />
                      <Bar
                        dataKey="total_units"
                        name="Units Available"
                        fill="#16a34a"
                        radius={[8, 8, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="flex h-full flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center">
                    <Boxes className="h-8 w-8 text-slate-400" />
                    <p className="mt-3 text-sm font-semibold text-slate-700">
                      No inventory items recorded yet
                    </p>
                    <p className="mt-1 max-w-sm text-xs text-slate-500">
                      Once coordinators log relief supplies in the inventory module, live stock
                      totals appear here automatically.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* 8. CONTACT INFORMATION */}
        <section id="contact" className="border-t border-slate-200/80 bg-white py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="grid gap-8 lg:grid-cols-12">
              <div className="lg:col-span-5">
                <span className="text-xs font-bold uppercase tracking-wider text-ngo-700">
                  Contact Information
                </span>
                <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
                  Reach Our Community Resource Desk
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-base">
                  Have supplies to drop off, want to organize a campus collection drive, or need
                  support accessing your donor or volunteer account? Get in touch with our team.
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2 lg:col-span-7">
                <div className="card-surface-hover p-5">
                  <MapPin className="h-5 w-5 text-ngo-600" />
                  <h3 className="mt-3 text-sm font-bold text-slate-900">NGO Outreach Hub</h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">
                    Community Resource Hub, Engineering College Mangalore
                  </p>
                </div>

                <div className="card-surface-hover p-5">
                  <Mail className="h-5 w-5 text-ngo-600" />
                  <h3 className="mt-3 text-sm font-bold text-slate-900">Email Support</h3>
                  <p className="mt-1 text-xs text-slate-600">chandanbhagoji53@gmail.com</p>
                  <p className="mt-0.5 text-xs text-slate-500">General &amp; Donation Inquiries</p>
                </div>

                <div className="card-surface-hover p-5">
                  <Phone className="h-5 w-5 text-ngo-600" />
                  <h3 className="mt-3 text-sm font-bold text-slate-900">Helpline</h3>
                  <p className="mt-1 text-xs text-slate-600">+91 8088036858</p>
                  <p className="mt-0.5 text-xs text-slate-500">Relief Dispatch &amp; Drop-off Desk</p>
                </div>

                <div className="card-surface-hover p-5">
                  <Clock className="h-5 w-5 text-ngo-600" />
                  <h3 className="mt-3 text-sm font-bold text-slate-900">Operating Hours</h3>
                  <p className="mt-1 text-xs text-slate-600">Monday – Saturday</p>
                  <p className="mt-0.5 text-xs text-slate-500">9:00 AM – 6:00 PM IST</p>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
