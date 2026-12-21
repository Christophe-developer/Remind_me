import { useEffect, useState } from 'react';
import { MailCheck, RefreshCw } from 'lucide-react';
import api from '../services/api';

export default function History() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/reminders');
      const list = Array.isArray(data) ? data : [];
      setRows(list.filter((r) => r.status === 'sent' || r.status === 'completed'));
    } catch {
      setRows([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => { load(); }, 0);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-brand-teal">Email logs</p>
          <h1 className="text-2xl md:text-3xl font-bold text-brand-navy">History</h1>
          <p className="text-slate-500 mt-1">Track when reminder emails were sent.</p>
        </div>
        <button onClick={load} className="inline-flex items-center gap-2 px-3 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50">
          <RefreshCw className="w-4 h-4" /> Refresh
        </button>
      </div>
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="text-left font-medium px-5 py-3">Reminder</th>
                <th className="text-left font-medium px-5 py-3">Recipient</th>
                <th className="text-left font-medium px-5 py-3">Scheduled</th>
                <th className="text-left font-medium px-5 py-3">Sent at</th>
                <th className="text-left font-medium px-5 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr><td className="px-5 py-6 text-slate-500" colSpan={5}>Loading...</td></tr>
              ) : rows.length === 0 ? (
                <tr><td className="px-5 py-6 text-slate-500" colSpan={5}>No sent reminders yet.</td></tr>
              ) : rows.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50/60">
                  <td className="px-5 py-3 font-medium text-brand-navy">
                    <span className="inline-flex items-center gap-2"><MailCheck className="w-4 h-4 text-brand-emerald" />{r.title}</span>
                  </td>
                  <td className="px-5 py-3 text-slate-600">{r.recipient_email}</td>
                  <td className="px-5 py-3 text-slate-600">{r.remind_at ? new Date(r.remind_at).toLocaleString() : '-'}</td>
                  <td className="px-5 py-3 text-slate-600">{r.sent_at ? new Date(r.sent_at).toLocaleString() : '-'}</td>
                  <td className="px-5 py-3">
                    <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium border ${r.status === 'sent' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-slate-100 text-slate-600 border-slate-200'}`}>
                      {r.status === 'sent' ? 'Sent' : 'Completed'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
