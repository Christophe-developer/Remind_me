import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { GoogleLogin } from '@react-oauth/google';
import logo from '../assets/logo.png';
import api, { setSession, isValidEmail, getRequestError } from '../services/api';
import AdBanner from '../components/AdBanner';
import { useNavigate } from 'react-router-dom';

export default function Register() {
  const nav = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    if (!form.name.trim()) return setError('Name is required.');
    if (!isValidEmail(form.email)) return setError('Please enter a valid email address. Registration rejected.');
    const strong = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z\d]).{8,}$/;
    if (!strong.test(form.password)) return setError('Password must be 8+ chars and include uppercase, lowercase, number, and symbol.');
    setLoading(true);
    try {
      const { data } = await api.post('/auth/register', { ...form, email: form.email.trim().toLowerCase() });
      setSuccess(data.message || 'Registration successful. Please check your email to verify your account.');
      setForm((f) => ({ ...f, password: '' }));
    } catch (err) {
      setError(getRequestError(err, 'Registration failed.'));
    } finally {
      setLoading(false);
    }
  };

  const resend = async () => {
    setError('');
    setSuccess('');
    if (!isValidEmail(form.email)) return setError('Enter your email first to resend verification.');
    try {
      const { data } = await api.post('/auth/resend-verification', { email: form.email.trim().toLowerCase() });
      setSuccess(data.message || 'Verification email sent.');
    } catch (err) {
      setError(getRequestError(err, 'Could not resend verification email.'));
    }
  };

  const handleGoogleSuccess = async (credentialResponse) => {
    setError('');
    try {
      const { data } = await api.post('/auth/google', { credential: credentialResponse.credential });
      setSession(data.token, data.user);
      nav('/dashboard');
    } catch (err) {
      setError(getRequestError(err, 'Google sign-in failed.'));
    }
  };

  return (
    <div className="min-h-screen bg-brand-bg flex flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-md">
        <Link to="/" className="flex items-center justify-center gap-3 mb-8">
          <img src={logo} alt="Remind Me logo" className="w-11 h-11 rounded-xl object-cover" />
          <span className="text-2xl font-bold text-brand-navy">Remind <span className="text-brand-emerald">Me</span></span>
        </Link>
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
          <div>
            <Link to="/" className="inline-flex items-center gap-2 text-sm font-medium text-slate-500 hover:text-brand-teal"><ArrowLeft className="w-4 h-4" />Back to Home</Link>
            <h1 className="text-2xl font-bold text-brand-navy mt-2">Create your account</h1>
            <p className="text-slate-500 text-sm mt-1">Register with a valid email. We’ll send a verification link before you can log in.</p>
          </div>
          {error && <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</div>}
          {success && <div className="text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">{success}</div>}

          <div className="flex justify-center">
            <GoogleLogin onSuccess={handleGoogleSuccess} onError={() => setError('Google Sign-In was cancelled or failed.')} shape="pill" size="large" text="signup_with" />
          </div>
          <p className="text-xs text-slate-400 text-center">Google accounts are verified by Google automatically.</p>

          <div className="flex items-center gap-3 text-xs text-slate-400">
            <div className="h-px bg-slate-200 flex-1" /><span>OR</span><div className="h-px bg-slate-200 flex-1" />
          </div>

          <form onSubmit={submit} className="space-y-4">
            <label className="block">
              <span className="text-sm font-medium text-slate-700">Full name</span>
              <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-emerald/40 focus:border-brand-emerald" placeholder="Your name" />
            </label>
            <label className="block">
              <span className="text-sm font-medium text-slate-700">Email (real, valid email)</span>
              <input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-emerald/40 focus:border-brand-emerald" placeholder="you@example.com" />
            </label>
            <label className="block">
              <span className="text-sm font-medium text-slate-700">Password</span>
              <input type="password" required minLength={8} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-emerald/40 focus:border-brand-emerald" placeholder="e.g. Remind@123" />
            </label>
            <button type="submit" disabled={loading} className="w-full py-2.5 rounded-lg bg-brand-emerald hover:bg-brand-teal text-white font-semibold disabled:opacity-60">
              {loading ? 'Creating account...' : 'Register & Send Verification'}
            </button>
          </form>
          <button type="button" onClick={resend} className="w-full text-sm text-brand-teal font-medium hover:underline">Resend verification email</button>
          <p className="text-sm text-slate-600 text-center">Already have an account? <Link to="/login" className="text-brand-teal font-semibold hover:underline">Login</Link></p>
        </div>
        <div className="mt-6"><AdBanner slot="register-banner" /></div>
      </div>
    </div>
  );
}
