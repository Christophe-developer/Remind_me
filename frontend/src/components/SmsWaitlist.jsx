import { useEffect, useState } from 'react';
import { CheckCircle2, MessageSquare } from 'lucide-react';
import api, { getRequestError } from '../services/api';

export default function SmsWaitlist() {
  const [joined, setJoined] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/sms-waitlist')
      .then(({ data }) => setJoined(Boolean(data.joined)))
      .catch((err) => setError(getRequestError(err, 'Failed to load SMS waitlist status.')))
      .finally(() => setLoading(false));
  }, []);

  const join = async () => {
    if (joined) return;
    setError('');
    setSaving(true);
    setJoined(true);
    try {
      await api.post('/sms-waitlist');
    } catch (err) {
      setJoined(false);
      setError(getRequestError(err, 'Failed to submit SMS waitlist request.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-5">
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-lg bg-sky-50 text-sky-600 flex items-center justify-center shrink-0">
          <MessageSquare className="w-5 h-5" />
        </div>
        <div className="min-w-0">
          <p className="font-semibold text-brand-navy">SMS reminders wait-list</p>
          <p className="text-sm text-slate-500 mt-1">SMS delivery is not active yet. Join the wait-list if you want reminders by phone.</p>
          <label className={`mt-3 inline-flex items-center gap-2 ${joined || loading || saving ? 'cursor-default' : 'cursor-pointer'}`}>
            <input type="checkbox" checked={joined} onChange={join} disabled={joined || loading || saving} readOnly={joined} className="w-4 h-4 accent-brand-emerald" />
            <span className="text-sm font-medium text-slate-700">If you want SMS on phone, click here to join the wait-list</span>
          </label>
          {loading && <p className="text-xs text-slate-400 mt-2">Loading status...</p>}
          {saving && <p className="text-xs text-slate-400 mt-2">Saving...</p>}
          {joined && !loading && !saving && (
            <p className="text-xs text-emerald-700 mt-2 inline-flex items-center gap-1"><CheckCircle2 className="w-3.5 h-3.5" />Submitted. Your wait-list request cannot be changed.</p>
          )}
          {error && <p className="text-xs text-red-700 mt-2">{error}</p>}
        </div>
      </div>
    </div>
  );
}