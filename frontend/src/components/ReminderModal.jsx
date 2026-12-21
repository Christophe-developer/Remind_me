import { useState } from 'react';
import { X, Plus, Trash2 } from 'lucide-react';
import { isValidEmail } from '../services/api';

const empty = { title: '', description: '', recipient_email: '', remind_dates: [''], repeat: 'none', repeat_count: 2 };

function expandDates(dates, repeat, count) {
  const out = [];
  const n = Math.max(1, Math.min(Number(count) || 1, 30));
  for (const d of dates) {
    const base = new Date(d);
    if (Number.isNaN(base.getTime())) continue;
    for (let i = 0; i < n; i++) {
      const dt = new Date(base);
      if (repeat === 'daily') dt.setDate(dt.getDate() + i);
      else if (repeat === 'weekly') dt.setDate(dt.getDate() + i * 7);
      else if (repeat === 'monthly') dt.setMonth(dt.getMonth() + i);
      else { out.push(d); break; }
      const pad = (x) => String(x).padStart(2, '0');
      out.push(`${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}`);
    }
  }
  return [...new Set(out)];
}

export default function ReminderModal({ open, onClose, onSave }) {
  const [form, setForm] = useState(empty);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  if (!open) return null;

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const setDate = (i, value) => setForm((f) => ({ ...f, remind_dates: f.remind_dates.map((d, idx) => (idx === i ? value : d)) }));
  const addDate = () => setForm((f) => ({ ...f, remind_dates: [...f.remind_dates, ''] }));
  const removeDate = (i) => setForm((f) => ({ ...f, remind_dates: f.remind_dates.filter((_, idx) => idx !== i) }));

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    const baseDates = form.remind_dates.filter(Boolean);
    if (!isValidEmail(form.recipient_email)) return setError('Please enter a valid recipient email address.');
    if (baseDates.length === 0) return setError('Please add at least one date and time.');
    const dates = expandDates(baseDates, form.repeat, form.repeat_count);
    setSaving(true);
    try {
      await onSave({
        title: form.title,
        description: form.description,
        recipient_email: form.recipient_email.trim().toLowerCase(),
        remind_dates: dates,
      });
      setForm(empty);
      onClose();
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Failed to save reminder.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-900/40" onClick={onClose} />
      <form onSubmit={submit} className="relative w-full max-w-lg bg-white rounded-2xl shadow-xl border border-slate-200 p-6 space-y-4 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold text-brand-navy">New Reminder</h2>
            <p className="text-sm text-slate-500">Send by email, with multiple/repeating dates.</p>
          </div>
          <button type="button" onClick={onClose} className="p-2 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100"><X className="w-5 h-5" /></button>
        </div>
        {error && <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</div>}

        <label className="block">
          <span className="text-sm font-medium text-slate-700">Event title</span>
          <input required value={form.title} onChange={set('title')} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-emerald/40 focus:border-brand-emerald" placeholder="e.g. Project meeting" />
        </label>
        <label className="block">
          <span className="text-sm font-medium text-slate-700">Description (optional)</span>
          <textarea value={form.description} onChange={set('description')} rows={3} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-emerald/40 focus:border-brand-emerald" placeholder="Add a note..." />
        </label>
        <label className="block">
          <span className="text-sm font-medium text-slate-700">Recipient email</span>
          <input required type="email" value={form.recipient_email} onChange={set('recipient_email')} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-emerald/40 focus:border-brand-emerald" placeholder="you@example.com" />
        </label>

        <div className="block">
          <div className="flex items-center justify-between mb-1">
            <span className="text-sm font-medium text-slate-700">Date & time(s)</span>
            <button type="button" onClick={addDate} className="inline-flex items-center gap-1 text-sm font-medium text-brand-teal hover:text-brand-emerald"><Plus className="w-4 h-4" /> Add date</button>
          </div>
          <div className="space-y-2">
            {form.remind_dates.map((dt, i) => (
              <div key={i} className="flex gap-2">
                <input required type="datetime-local" value={dt} onChange={(e) => setDate(i, e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-emerald/40 focus:border-brand-emerald" />
                {form.remind_dates.length > 1 && (
                  <button type="button" onClick={() => removeDate(i)} className="p-2.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg" aria-label="Remove date"><Trash2 className="w-4 h-4" /></button>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="text-sm font-medium text-slate-700">Repeat</span>
            <select value={form.repeat} onChange={set('repeat')} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-emerald/40 focus:border-brand-emerald">
              <option value="none">No repeat</option>
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
            </select>
          </label>
          <label className="block">
            <span className="text-sm font-medium text-slate-700">Occurrences</span>
            <input type="number" min={1} max={30} value={form.repeat_count} onChange={set('repeat_count')} disabled={form.repeat === 'none'} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm disabled:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-brand-emerald/40 focus:border-brand-emerald" />
          </label>
        </div>
        {form.repeat !== 'none' && <p className="text-xs text-slate-500">This will create the event for each selected date, repeated {form.repeat} ({form.repeat_count} times).</p>}

        <div className="flex justify-end gap-3 pt-2">
          <button type="button" onClick={onClose} className="px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg">Cancel</button>
          <button type="submit" disabled={saving} className="px-5 py-2.5 text-sm font-semibold text-white bg-brand-emerald hover:bg-brand-teal rounded-lg disabled:opacity-60">{saving ? 'Saving...' : 'Save reminder'}</button>
        </div>
      </form>
    </div>
  );
}