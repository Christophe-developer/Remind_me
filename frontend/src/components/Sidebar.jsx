import { NavLink } from 'react-router-dom';
import { LayoutDashboard, History, Settings } from 'lucide-react';
import logo from '../assets/logo.png';

const links = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/history', label: 'History', icon: History },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export default function Sidebar({ className = '' }) {
  return (
    <aside className={`w-60 bg-white border-r border-slate-200 flex-col min-h-full ${className}`}>
      <div className="h-16 px-5 flex items-center gap-3 border-b border-slate-100">
        <img src={logo} alt="Remind Me logo" className="w-9 h-9 rounded-lg object-cover" />
        <span className="text-xl font-bold text-brand-navy">Remind <span className="text-brand-emerald">Me</span></span>
      </div>
      <nav className="flex-1 p-4 space-y-1">
        {links.map(({ to, label, icon: Icon }) => (
          <NavLink key={to} to={to} className={({ isActive }) =>
            `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${isActive ? 'bg-emerald-50 text-brand-teal' : 'text-slate-600 hover:bg-slate-50 hover:text-brand-navy'}`
          }>
            <Icon className="w-5 h-5" />{label}
          </NavLink>
        ))}
      </nav>
      <div className="p-4 border-t border-slate-100">
        {/* <button onClick={onNew} className="w-full flex items-center justify-center gap-2 bg-brand-emerald hover:bg-brand-teal text-white font-semibold py-2.5 rounded-lg transition-colors">
          <Plus className="w-4 h-4" /> New Reminder
        </button> */}
      </div>
    </aside>
  );
}
