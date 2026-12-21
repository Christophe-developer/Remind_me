import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { useNavigate, Link } from 'react-router-dom';
import logo from '../assets/logo.png';
import api, { setAdminSession, getRequestError } from '../services/api';

export default function AdminLogin() {
  const nav = useNavigate();
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const { data } = await api.post('/admin/login', {
        email: String(form.email || '').trim().toLowerCase(),
        password: String(form.password || ''),
      });
      setAdminSession(data.token, data.admin);
      nav('/admin/dashboard');
    } catch (err) {
      setError(getRequestError(err, 'Admin login failed.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-brand-bg flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
        <Link to="/" className="flex items-center justify-center gap-3 mb-6">
          <img src={logo} alt="Remind Me logo" className="w-11 h-11 rounded-xl object-cover" />
          <span className="text-2xl font-bold text-brand-navy">Remind <span className="text-brand-emerald">Me</span></span>
        </Link>
        <h1 className="text-2xl font-bold text-brand-navy text-center">Admin Login</h1>
        <p className="text-sm text-slate-500 text-center mt-1 mb-5">Track users and reminders usage. Use username <span className="font-semibold text-brand-teal">remindme907</span> or your admin email.</p>
        {error && <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2 mb-4">{error}</div>}
        <form onSubmit={submit} className="space-y-4">
          <label className="block">
            <span className="text-sm font-medium text-slate-700">Admin email or username</span>
            <input required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-emerald/40 focus:border-brand-emerald" placeholder="remindme907 or remindme907@gmail.com" />
          </label>
          <label className="block">
            <span className="text-sm font-medium text-slate-700">Password</span>
            <div className="relative mt-1">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 pr-11 text-sm focus:outline-none focus:ring-2 focus:ring-brand-emerald/40 focus:border-brand-emerald"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-1 top-1/2 -translate-y-1/2 p-2 text-slate-400 hover:text-brand-teal"
                title={showPassword ? 'Hide password' : 'Show password'}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </label>
          <button disabled={loading} className="w-full py-2.5 rounded-lg bg-brand-emerald hover:bg-brand-teal text-white font-semibold disabled:opacity-60">{loading ? 'Signing in...' : 'Login as Admin'}</button>
        </form>
      </div>
    </div>
  );
}