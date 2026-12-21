import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import logo from '../assets/logo.png';
import api from '../services/api';

export default function VerifyEmail() {
  const [params] = useSearchParams();
  const [state, setState] = useState({ loading: true, ok: false, message: 'Verifying your email...' });

  useEffect(() => {
    const timer = setTimeout(() => {
      const token = params.get('token');
      if (!token) {
        setState({ loading: false, ok: false, message: 'Missing verification token.' });
        return;
      }
      api.get(`/auth/verify-email?token=${encodeURIComponent(token)}`)
        .then(({ data }) => setState({ loading: false, ok: true, message: data.message || 'Email verified successfully.' }))
        .catch((err) => setState({ loading: false, ok: false, message: err.response?.data?.message || 'Verification failed.' }));
    }, 0);
    return () => clearTimeout(timer);
  }, [params]);

  return (
    <div className="min-h-screen bg-brand-bg flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-sm p-8 text-center">
        <img src={logo} alt="Remind Me logo" className="w-14 h-14 rounded-xl object-cover mx-auto mb-4" />
        <h1 className="text-2xl font-bold text-brand-navy mb-3">Email verification</h1>
        <p className={`text-sm ${state.loading ? 'text-slate-600' : state.ok ? 'text-emerald-700' : 'text-red-700'}`}>{state.message}</p>
        <div className="mt-6">
          <Link to="/login" className="inline-flex px-5 py-2.5 rounded-lg bg-brand-emerald hover:bg-brand-teal text-white font-semibold">Go to Login</Link>
        </div>
      </div>
    </div>
  );
}
