import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ChevronRight,
  HeartHandshake,
  Info,
  LogIn,
  Mail,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';

const MENU_OPTIONS = [
  {
    label: 'Donate Now',
    description: 'Make a verified UPI / Razorpay monetary donation of any amount',
    to: '/donate',
    icon: HeartHandshake,
    accent: 'bg-ngo-600 text-white',
  },
  {
    label: 'Admin Login',
    description: 'Sign in to the NGO coordinator dashboard and management tools',
    to: '/admin/login',
    icon: ShieldCheck,
    accent: 'bg-slate-900 text-white',
  },
  {
    label: 'User Login',
    description: 'Access your donor & volunteer portal to view or log contributions',
    to: '/login',
    icon: LogIn,
    accent: 'bg-ngo-600 text-white',
  },
  {
    label: 'Register',
    description: 'Create a new donor or volunteer account in seconds',
    to: '/register',
    icon: UserPlus,
    accent: 'bg-ngo-100 text-ngo-700',
  },
  {
    label: 'About',
    description: 'Learn about our NGO, our mission, vision, and relief work',
    to: '/#about',
    icon: Info,
    accent: 'bg-ngo-50 text-ngo-700',
  },
  {
    label: 'Contact',
    description: 'Reach our community resource desk, address, phone, and email',
    to: '/#contact',
    icon: Mail,
    accent: 'bg-ngo-50 text-ngo-700',
  },
];

export default function MenuPage() {
  const navigate = useNavigate();

  const handleBack = () => {
    navigate('/');
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800">
      {/* Top Bar: ONLY a Back button to return to the homepage */}
      <div className="border-b border-slate-200/80 bg-white">
        <div className="mx-auto flex max-w-3xl items-center px-4 py-4 sm:px-6">
          <button
            type="button"
            onClick={handleBack}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm transition-all duration-200 hover:border-ngo-300 hover:bg-ngo-50 hover:text-ngo-800 focus:outline-none focus:ring-2 focus:ring-ngo-500"
          >
            <ArrowLeft className="h-4 w-4" />
            Back
          </button>
        </div>
      </div>

      {/* Menu Navigation Options */}
      <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
        <div className="animate-fade-up">
          <span className="text-xs font-bold uppercase tracking-wider text-ngo-700">
            Navigation Menu
          </span>
          <h1 className="mt-1.5 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            Where would you like to go?
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            Choose a portal or jump directly to a section on the homepage.
          </p>

          <nav className="mt-8 space-y-3" aria-label="Menu navigation options">
            {MENU_OPTIONS.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.label}
                  to={item.to}
                  className="group flex items-center justify-between gap-4 rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-ngo-300 hover:shadow-md"
                >
                  <div className="flex items-center gap-4">
                    <div
                      className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl transition-transform duration-200 group-hover:scale-105 ${item.accent}`}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <div>
                      <h2 className="text-base font-bold text-slate-900 group-hover:text-ngo-700">
                        {item.label}
                      </h2>
                      <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">
                        {item.description}
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="h-5 w-5 shrink-0 text-slate-400 transition-transform duration-200 group-hover:translate-x-1 group-hover:text-ngo-600" />
                </Link>
              );
            })}
          </nav>
        </div>
      </main>
    </div>
  );
}
