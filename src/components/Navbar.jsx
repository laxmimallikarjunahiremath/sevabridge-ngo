import { Link } from 'react-router-dom';
import { HeartHandshake, MoreVertical } from 'lucide-react';

export default function Navbar() {
  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6 lg:px-8">
        {/* Left: NGO Logo and Name */}
        <Link to="/" className="group flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-ngo-600 text-white shadow-sm transition-transform duration-300 group-hover:scale-105">
            <HeartHandshake className="h-5 w-5" />
          </div>
          <div>
            <span className="block text-base font-bold tracking-tight text-slate-900 sm:text-lg">
              SevaBridge NGO
            </span>
            <span className="block text-[11px] font-semibold uppercase tracking-wider text-ngo-700">
              Donation &amp; Resource Network
            </span>
          </div>
        </Link>

        {/* Right: Three Vertical Dots Menu Icon */}
        <Link
          to="/menu"
          aria-label="Open navigation menu"
          title="Open Menu"
          className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 shadow-sm transition-all duration-200 hover:border-ngo-300 hover:bg-ngo-50 hover:text-ngo-700 focus:outline-none focus:ring-2 focus:ring-ngo-500 focus:ring-offset-2"
        >
          <MoreVertical className="h-5 w-5" />
        </Link>
      </div>
    </header>
  );
}
