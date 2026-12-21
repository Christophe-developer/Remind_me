import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { GoogleLogin } from '@react-oauth/google';
import { ArrowLeft, Eye, EyeOff } from 'lucide-react';
import logo from '../assets/logo.png';
import api, { setSession, isValidEmail, getRequestError } from '../services/api';
import AdBanner from '../components/AdBanner';

export default function Login() {
  const nav = useNavigate();
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setInfo('');
    if (!isValidEmail(form.email)) return setError('Please enter a valid email address.');
    setLoading(true);
    try {
      const { data } = await api.post('/auth/login', form);
      setSession(data.token, data.user);
      nav('/dashboard');
    } catch (err) {
      const msg = getRequestError(err, 'Login failed.');
      setError(msg);
      if (err.response?.data?.needsVerification) setInfo('You can resend the verification email below.');
    } finally {
      setLoading(false);
    }
  };

  const resend = async () => {
    setError(''); setInfo('');
    if (!isValidEmail(form.email)) return setError('Enter your email first.');
    try {
      const { data } = await api.post('/auth/resend-verification', { email: form.email.trim().toLowerCase() });
      setInfo(data.message || 'Verification email sent.');
    } catch (err) {
      setError(getRequestError(err, 'Could not resend verification email.'));
    }
  };

  const handleGoogleSuccess = async (credentialResponse) => {
    setError(''); setInfo('');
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
            <h1 className="text-2xl font-bold text-brand-navy mt-2">Welcome back</h1>
            <p className="text-slate-500 text-sm mt-1">Log in after verifying your email (or use Google).</p>
          </div>
          {error && <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</div>}
          {info && <div className="text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">{info}</div>}

          <div className="flex justify-center">
            <GoogleLogin onSuccess={handleGoogleSuccess} onError={() => setError('Google Sign-In was cancelled or failed.')} shape="pill" size="large" text="continue_with" />
          </div>

          <div className="flex items-center gap-3 text-xs text-slate-400">
            <div className="h-px bg-slate-200 flex-1" /><span>OR</span><div className="h-px bg-slate-200 flex-1" />
          </div>

          <form onSubmit={submit} className="space-y-4">
            <label className="block">
              <span className="text-sm font-medium text-slate-700">Email</span>
              <input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-emerald/40 focus:border-brand-emerald" placeholder="you@example.com" />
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
                  placeholder="Your password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((value) => !value)}
                  className="absolute right-1 top-1/2 -translate-y-1/2 p-2 text-slate-400 hover:text-brand-teal"
                  title={showPassword ? 'Hide password' : 'Show password'}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </label>
            <button type="submit" disabled={loading} className="w-full py-2.5 rounded-lg bg-brand-emerald hover:bg-brand-teal text-white font-semibold disabled:opacity-60">
              {loading ? 'Logging in...' : 'Login'}
            </button>
          </form>
          <button type="button" onClick={resend} className="w-full text-sm text-brand-teal font-medium hover:underline">Resend verification email</button>
          <p className="text-sm text-slate-600 text-center">No account? <Link to="/register" className="text-brand-teal font-semibold hover:underline">Register</Link></p>
        </div>
        <div className="mt-6"><AdBanner slot="login-banner" /></div>
      </div>
    </div>
  );
}
