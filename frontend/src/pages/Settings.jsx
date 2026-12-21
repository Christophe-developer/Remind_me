import { useState } from 'react';
import SmsWaitlist from '../components/SmsWaitlist';

export default function Settings() {
  const [email, setEmail] = useState('');
  const [tz, setTz] = useState('Africa/Kigali');
  const [saved, setSaved] = useState(false);

  const save = (e) => {
    e.preventDefault();
    localStorage.setItem('remindme_settings', JSON.stringify({ email, tz }));
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    <div className="space-y-6 max-w-2xl">
      <SmsWaitlist />
      <div>
        <p className="text-sm font-medium text-brand-teal">Preferences</p>
        <h1 className="text-2xl md:text-3xl font-bold text-brand-navy">Settings</h1>
        <p className="text-slate-500 mt-1">Configure your default notification details.</p>
      </div>
      <form onSubmit={save} className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
        <label className="block">
          <span className="text-sm font-medium text-slate-700">Default notification email</span>
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-emerald/40 focus:border-brand-emerald" />
        </label>
        <label className="block">
          <span className="text-sm font-medium text-slate-700">Timezone</span>
          <select value={tz} onChange={(e) => setTz(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-emerald/40 focus:border-brand-emerald">
            <option value="Africa/Kigali">Africa/Kigali (GMT+2)</option>
            <option value="UTC">UTC</option>
            <option value="Africa/Nairobi">Africa/Nairobi (GMT+3)</option>
          </select>
        </label>
        <div className="flex items-center gap-3">
          <button type="submit" className="px-5 py-2.5 text-sm font-semibold text-white bg-brand-emerald hover:bg-brand-teal rounded-lg">Save settings</button>
          {saved && <span className="text-sm text-emerald-700">Saved.</span>}
        </div>
      </form>
    </div>
  );
}
