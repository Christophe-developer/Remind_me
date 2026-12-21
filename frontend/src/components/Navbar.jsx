import { Menu, LogOut } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import logo from '../assets/logo.png';
import { clearSession, getStoredUser } from '../services/api';

export default function Navbar({ title, onMenu }) {
  const nav = useNavigate();
  const user = getStoredUser();
  const initial = (user?.name || user?.email || 'U').trim().charAt(0).toUpperCase();

  const logout = () => {
    clearSession();
    nav('/login');
  };

  return (
    <header className="h-16 bg-white/80 backdrop-blur border-b border-slate-200 flex items-center justify-between px-4 md:px-8 sticky top-0 z-10">
      <div className="flex items-center gap-3">
        <button className="md:hidden p-2 -ml-2 text-slate-600" onClick={onMenu} aria-label="Open menu">
          <Menu className="w-5 h-5" />
        </button>
        <div className="md:hidden flex items-center gap-2">
          <img src={logo} alt="Remind Me" className="w-7 h-7 rounded-md object-cover" />
          <span className="font-bold text-brand-navy">Remind <span className="text-brand-emerald">Me</span></span>
        </div>
        <h1 className="hidden md:block text-lg font-semibold text-brand-navy">{title}</h1>
      </div>
      <div className="flex items-center gap-3">
        <div className="hidden sm:block text-right">
          <p className="text-sm font-medium text-brand-navy leading-tight">{user?.name || 'User'}</p>
          <p className="text-xs text-slate-500">{user?.email || ''}</p>
        </div>
        <div className="w-9 h-9 rounded-full bg-brand-emerald text-white flex items-center justify-center text-sm font-semibold">{initial}</div>
        <button onClick={logout} className="inline-flex items-center gap-2 px-3 py-2 text-sm text-slate-600 hover:text-red-600 hover:bg-red-50 rounded-lg" title="Log out">
          <LogOut className="w-4 h-4" /><span className="hidden sm:inline">Logout</span>
        </button>
      </div>
    </header>
  );
}
