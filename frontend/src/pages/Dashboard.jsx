import { useEffect, useMemo, useState } from 'react';
import { CalendarClock, MailCheck, AlarmClock, Plus, Search } from 'lucide-react';
import ReminderCard from '../components/ReminderCard';
import ReminderModal from '../components/ReminderModal';
import AdBanner from '../components/AdBanner';
import SmsWaitlist from '../components/SmsWaitlist';
import api, { getStoredUser } from '../services/api';

export default function Dashboard() {
  const [reminders, setReminders] = useState([]);
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const user = getStoredUser();

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get('/reminders');
      setReminders(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load reminders.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => { load(); }, 0);
    return () => clearTimeout(timer);
  }, []);
  useEffect(() => {
    const open = () => setModalOpen(true);
    window.addEventListener('open-reminder-modal', open);
    return () => window.removeEventListener('open-reminder-modal', open);
  }, []);

  const filtered = useMemo(() => {
    return reminders.filter((r) => {
      if (filter !== 'all' && r.status !== filter) return false;
      if (query && !`${r.title} ${r.description || ''} ${r.recipient_email}`.toLowerCase().includes(query.toLowerCase())) return false;
      return true;
    });
  }, [reminders, filter, query]);

  const stats = {
    upcoming: reminders.filter((r) => r.status === 'pending').length,
    sent: reminders.filter((r) => r.status === 'sent').length,
    today: reminders.filter((r) => r.status === 'pending' && new Date(r.remind_at).toDateString() === new Date().toDateString()).length,
  };

  const save = async (form) => {
    await api.post('/reminders', form);
    await load();
  };
  const remove = async (id) => {
    const prev = reminders;
    setReminders((r) => r.filter((x) => x.id !== id));
    try { await api.delete(`/reminders/${id}`); } catch { setReminders(prev); }
  };
  const complete = async (id) => {
    const prev = reminders;
    setReminders((r) => r.map((x) => (x.id === id ? { ...x, status: 'completed' } : x)));
    try { await api.patch(`/reminders/${id}`, { status: 'completed' }); } catch { setReminders(prev); }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-brand-teal">Welcome back{user?.name ? `, ${user.name.split(' ')[0]}` : ''}</p>
          <h1 className="text-2xl md:text-3xl font-bold text-brand-navy">Your reminders</h1>
          <p className="text-slate-500 mt-1">Your private dashboard — only your reminders are shown here.</p>
        </div>
        <button onClick={() => setModalOpen(true)} className="inline-flex items-center justify-center gap-2 bg-brand-emerald hover:bg-brand-teal text-white font-semibold px-5 py-2.5 rounded-lg transition-colors">
          <Plus className="w-4 h-4" /> New Reminder
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Stat icon={AlarmClock} label="Due today" value={stats.today} tone="bg-amber-50 text-amber-600" />
        <Stat icon={CalendarClock} label="Upcoming" value={stats.upcoming} tone="bg-emerald-50 text-brand-emerald" />
        <Stat icon={MailCheck} label="Emails sent" value={stats.sent} tone="bg-teal-50 text-brand-teal" />
      </div>

      <SmsWaitlist />

      <AdBanner slot="dashboard-top" />

      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col md:flex-row gap-4 md:items-center md:justify-between">
        <div className="flex gap-2 flex-wrap">
          {['all', 'pending', 'sent', 'completed'].map((f) => (
            <button key={f} onClick={() => setFilter(f)} className={`px-3 py-1.5 rounded-lg text-sm font-medium capitalize transition-colors ${filter === f ? 'bg-brand-navy text-white' : 'text-slate-600 hover:bg-slate-100'}`}>{f}</button>
          ))}
        </div>
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search reminders..." className="pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-sm w-full md:w-72 focus:outline-none focus:ring-2 focus:ring-brand-emerald/40 focus:border-brand-emerald" />
        </div>
      </div>

      {error && <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</div>}

      <div className="space-y-3">
        {loading ? (
          <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-slate-500">Loading reminders...</div>
        ) : filtered.length === 0 ? (
          <div className="bg-white rounded-xl border border-dashed border-slate-300 p-10 text-center text-slate-500">
            <p className="font-medium text-slate-700">No reminders found</p>
            <p className="text-sm mt-1">Create one to get an email when it matters.</p>
          </div>
        ) : filtered.map((r) => <ReminderCard key={r.id} reminder={r} onDelete={remove} onComplete={complete} />)}
      </div>

      <ReminderModal open={modalOpen} onClose={() => setModalOpen(false)} onSave={save} />
    </div>
  );
}

function Stat({ icon: Icon, label, value, tone }) {
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-5 flex items-center gap-4">
      <div className={`w-11 h-11 rounded-lg flex items-center justify-center ${tone}`}><Icon className="w-5 h-5" /></div>
      <div>
        <p className="text-2xl font-bold text-brand-navy">{value}</p>
        <p className="text-sm text-slate-500">{label}</p>
      </div>
    </div>
  );
}
