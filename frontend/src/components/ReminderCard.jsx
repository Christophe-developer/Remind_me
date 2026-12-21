import { Calendar, Mail, Clock, Trash2, CheckCircle2 } from 'lucide-react';

const statusStyles = {
  pending: 'bg-amber-50 text-amber-700 border-amber-200',
  sent: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  completed: 'bg-slate-100 text-slate-600 border-slate-200',
};

export default function ReminderCard({ reminder, onDelete, onComplete }) {
  const status = reminder.status || 'pending';
  const when = reminder.remind_at ? new Date(reminder.remind_at) : null;
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm hover:shadow-md transition-shadow">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 mb-1 flex-wrap">
            <h3 className="font-semibold text-brand-navy truncate">{reminder.title}</h3>
            <span className={`text-xs px-2 py-0.5 rounded-full border capitalize ${statusStyles[status] || statusStyles.pending}`}>{status}</span>
          </div>
          {reminder.description && <p className="text-sm text-slate-500 mb-3 line-clamp-2">{reminder.description}</p>}
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-500">
            <span className="inline-flex items-center gap-1.5"><Calendar className="w-4 h-4 text-brand-teal" />{when ? when.toLocaleDateString() : 'No date'}</span>
            <span className="inline-flex items-center gap-1.5"><Clock className="w-4 h-4 text-brand-teal" />{when ? when.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '--:--'}</span>
            <span className="inline-flex items-center gap-1.5"><Mail className="w-4 h-4 text-brand-teal" />{reminder.recipient_email || '-'}</span>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {status !== 'completed' && (
            <button onClick={() => onComplete(reminder.id)} className="p-2 text-slate-400 hover:text-brand-emerald hover:bg-emerald-50 rounded-lg" title="Mark complete">
              <CheckCircle2 className="w-5 h-5" />
            </button>
          )}
          <button onClick={() => onDelete(reminder.id)} className="p-2 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg" title="Delete">
            <Trash2 className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>
  );
}