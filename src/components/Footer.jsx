import { Link } from 'react-router-dom';
import { HeartHandshake, Mail, MapPin, Phone, ShieldCheck } from 'lucide-react';

export default function Footer() {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="border-t border-slate-200 bg-white">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-10 md:grid-cols-4">
          <div className="md:col-span-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-ngo-600 text-white">
                <HeartHandshake className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">SevaBridge NGO</h3>
                <p className="text-xs font-medium text-ngo-700">
                  Donation &amp; Resource Management System
                </p>
              </div>
            </div>
            <p className="mt-4 max-w-md text-sm leading-relaxed text-slate-600">
              A transparent community platform built to coordinate monetary donations, in-kind relief
              supplies, volunteer field teams, and verified inventory distribution using live
              PostgreSQL records.
            </p>
            <div className="mt-4 inline-flex items-center gap-2 rounded-lg bg-ngo-50 px-3 py-1.5 text-xs font-medium text-ngo-800">
              <ShieldCheck className="h-4 w-4 text-ngo-600" />
              Role-Based Access &amp; Row Level Security Enabled
            </div>
          </div>

          <div>
            <h4 className="text-sm font-semibold uppercase tracking-wider text-slate-900">
              Portals
            </h4>
            <ul className="mt-4 space-y-2.5 text-sm text-slate-600">
              <li>
                <Link to="/" className="transition-colors hover:text-ngo-700">
                  Home Page
                </Link>
              </li>
              <li>
                <Link to="/login" className="transition-colors hover:text-ngo-700">
                  User Login
                </Link>
              </li>
              <li>
                <Link to="/register" className="transition-colors hover:text-ngo-700">
                  User Registration
                </Link>
              </li>
              <li>
                <Link to="/admin/login" className="transition-colors hover:text-ngo-700">
                  Admin Login
                </Link>
              </li>
              <li>
                <Link to="/admin/dashboard" className="transition-colors hover:text-ngo-700">
                  Admin Dashboard
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="text-sm font-semibold uppercase tracking-wider text-slate-900">
              Community Desk
            </h4>
            <ul className="mt-4 space-y-3 text-sm text-slate-600">
              <li className="flex items-start gap-2.5">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-ngo-600" />
                <span>Community Resource Hub, Engineering College Mangalore</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Mail className="h-4 w-4 shrink-0 text-ngo-600" />
                <span>chandanbhagoji53@gmail.com</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Phone className="h-4 w-4 shrink-0 text-ngo-600" />
                <span>+91 8088036858 (Mon – Sat, 9:00 AM – 6:00 PM)</span>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-center justify-between gap-4 border-t border-slate-100 pt-6 text-xs text-slate-500 sm:flex-row">
          <p>&copy; {currentYear} SevaBridge NGO Donation &amp; Resource Management System.</p>
          <p>Built with React.js, Tailwind CSS, Recharts &amp; Supabase PostgreSQL.</p>
        </div>
      </div>
    </footer>
  );
}
