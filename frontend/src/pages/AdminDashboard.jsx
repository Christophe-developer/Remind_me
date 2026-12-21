import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Users, UserCheck, ListChecks, Mail, MessageSquare, LogOut, LayoutDashboard,
  Activity, RefreshCw, Search, Download, Server, Database, ShieldCheck,
  Clock, CheckCircle2, AlertCircle, CalendarDays, TrendingUp,
} from 'lucide-react';
import api, { clearAdminSession, getRequestError, getStoredAdmin } from '../services/api';
import logo from '../assets/logo.png';

const TABS = [
  { key: 'overview', label: 'Overview', icon: LayoutDashboard },
  { key: 'users', label: 'Users', icon: Users },
  { key: 'reminders', label: 'Reminders', icon: ListChecks },
  { key: 'waitlist', label: 'SMS wait-list', icon: MessageSquare },
  { key: 'system', label: 'System', icon: Server },
];

const formatDate = (value) => {
  if (!value) return '-';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString();
};

const dayKey = (value) => {
  if (!value) return '';
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value).slice(0, 10);
};

const buildSeries = (rows) => {
  const counts = new Map((rows || []).map((row) => [dayKey(row.day), Number(row.count || 0)]));
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date();
    date.setHours(12, 0, 0, 0);
    date.setDate(date.getDate() - (6 - index));
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    return {
      day: key,
      label: date.toLocaleDateString(undefined, { weekday: 'short' }),
      count: Number(counts.get(key) || 0),
    };
  });
};

const downloadCsv = (filename, rows) => {
  if (!rows.length) return;
  const headers = Object.keys(rows[0]);
  const escape = (value) => `"${String(value ?? '').replace(/"/g, '""')}"`;
  const csv = [headers.join(','), ...rows.map((row) => headers.map((header) => escape(row[header])).join(','))].join('\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
};

function StatCard({ icon: Icon, label, value, hint, tone = 'bg-emerald-50 text-brand-emerald' }) {
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-5">
      <div className="flex items-start justify-between gap-3">
        <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${tone}`}><Icon className="w-5 h-5" /></div>
        {hint && <span className="text-xs text-slate-400 text-right">{hint}</span>}
      </div>
      <p className="text-2xl font-bold text-brand-navy mt-4">{value}</p>
      <p className="text-sm text-slate-500">{label}</p>
    </div>
  );
}

function BarChart({ data, title, subtitle }) {
  const max = Math.max(1, ...data.map((item) => item.count));
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-5">
      <h2 className="font-semibold text-brand-navy">{title}</h2>
      <p className="text-sm text-slate-500 mb-4">{subtitle}</p>
      <div className="flex items-end gap-2 h-52">
        {data.map((item) => (
          <div key={item.day} className="flex-1 flex flex-col items-center gap-2 min-w-0">
            <span className="text-xs text-slate-500">{item.count}</span>
            <div className="w-full bg-slate-50 rounded-t-md h-36 flex items-end">
              <div className="w-full bg-brand-emerald rounded-t-md transition-all" style={{ height: `${Math.max(5, (item.count / max) * 100)}%` }} />
            </div>
            <span className="text-[11px] text-slate-500">{item.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function Badge({ children, tone = 'bg-slate-100 text-slate-700' }) {
  return <span className={`inline-flex px-2.5 py-1 rounded-full text-xs font-medium ${tone}`}>{children}</span>;
}

const statusTone = (status) => ({
  pending: 'bg-amber-50 text-amber-700',
  sent: 'bg-sky-50 text-sky-700',
  completed: 'bg-emerald-50 text-emerald-700',
  cancelled: 'bg-red-50 text-red-700',
}[status] || 'bg-slate-100 text-slate-700');

function TableCard({ title, subtitle, action, headers, children, empty, colSpan }) {
  return (
    <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-semibold text-brand-navy">{title}</h2>
          {subtitle && <p className="text-sm text-slate-500">{subtitle}</p>}
        </div>
        {action}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-slate-600">
            <tr>{headers.map((header) => <th key={header} className="text-left font-medium px-5 py-3 whitespace-nowrap">{header}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {children}
            {empty && <tr><td className="px-5 py-8 text-center text-slate-500" colSpan={colSpan}>No matching records.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Toolbar({ search, setSearch, placeholder, children }) {
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap items-center gap-3">
      <div className="relative flex-1 min-w-56">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={placeholder}
          className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-emerald/40 focus:border-brand-emerald"
        />
      </div>
      {children}
    </div>
  );
}

const selectClass = 'rounded-lg border border-slate-300 px-3 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-brand-emerald/40 focus:border-brand-emerald';

export default function AdminDashboard() {
  const nav = useNavigate();
  const storedAdmin = getStoredAdmin();
  const [stats, setStats] = useState(null);
  const [tab, setTab] = useState('overview');
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [verifiedFilter, setVerifiedFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const loadStats = useCallback(async (showRefreshing = false) => {
    if (showRefreshing) setRefreshing(true);
    try {
      const { data } = await api.get('/admin/stats');
      setStats(data);
      setError('');
    } catch (err) {
      setError(getRequestError(err, 'Failed to load admin data.'));
      if (err.response?.status === 401) {
        clearAdminSession();
        nav('/admin/login');
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [nav]);

  useEffect(() => {
    const initial = setTimeout(() => loadStats(), 0);
    const timer = setInterval(() => loadStats(), 60000);
    return () => { clearTimeout(initial); clearInterval(timer); };
  }, [loadStats]);

  const changeTab = (key) => { setTab(key); setPage(1); };
  const changeQuery = (value) => { setQuery(value); setPage(1); };
  const changeStatusFilter = (value) => { setStatusFilter(value); setPage(1); };
  const changeVerifiedFilter = (value) => { setVerifiedFilter(value); setPage(1); };

  const logout = () => { clearAdminSession(); nav('/admin/login'); };

  const users = stats?.users || {};
  const tasks = stats?.tasks || {};
  const waitlist = stats?.waitlist || { count: 0, users: [] };
  const health = stats?.health || {};
  const account = stats?.account || storedAdmin || {};
  const reminderSeries = useMemo(() => buildSeries(stats?.byDay), [stats?.byDay]);
  const userSeries = useMemo(() => buildSeries(stats?.usersByDay), [stats?.usersByDay]);
  const activity = stats?.activity || [];
  const statusRows = [
    { status: 'pending', count: Number(tasks.pending || 0) },
    { status: 'sent', count: Number(tasks.sent || 0) },
    { status: 'completed', count: Number(tasks.completed || 0) },
    { status: 'cancelled', count: Number(tasks.cancelled || 0) },
  ];
  const maxStatus = Math.max(1, ...statusRows.map((row) => row.count));

  const filteredUsers = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return (stats?.usersList || []).filter((user) => {
      const matchesQuery = !needle || [user.name, user.email].some((value) => String(value || '').toLowerCase().includes(needle));
      const matchesVerified = verifiedFilter === 'all' || (verifiedFilter === 'verified' ? user.is_verified : !user.is_verified);
      return matchesQuery && matchesVerified;
    });
  }, [stats?.usersList, query, verifiedFilter]);

  const filteredReminders = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return (stats?.remindersList || []).filter((item) => {
      const matchesQuery = !needle || [item.title, item.user_name, item.user_email, item.recipient_email].some((value) => String(value || '').toLowerCase().includes(needle));
      const matchesStatus = statusFilter === 'all' || item.status === statusFilter;
      return matchesQuery && matchesStatus;
    });
  }, [stats?.remindersList, query, statusFilter]);

  const filteredWaitlist = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return (waitlist.users || []).filter((item) => !needle || [item.name, item.email].some((value) => String(value || '').toLowerCase().includes(needle)));
  }, [waitlist.users, query]);

  const pageSize = 10;
  const pageCount = Math.max(1, Math.ceil(({ users: filteredUsers, reminders: filteredReminders, waitlist: filteredWaitlist }[tab] || []).length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const pageRows = (rows) => rows.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const verifiedRate = users.total ? (((users.verified || 0) / users.total) * 100).toFixed(1) : '0.0';
  const activationRate = users.total ? (((users.accessed || 0) / users.total) * 100).toFixed(1) : '0.0';
  const uptimeMinutes = health.uptimeSeconds ? Math.round(health.uptimeSeconds / 60) : 0;
  const navCount = { overview: 0, users: users.total || 0, reminders: tasks.total || 0, waitlist: waitlist.count || 0, system: 0 };

  if (loading && !stats) {
    return (
      <div className="min-h-screen bg-brand-bg flex items-center justify-center">
        <div className="text-center">
          <RefreshCw className="w-8 h-8 animate-spin text-brand-emerald mx-auto" />
          <p className="mt-3 text-sm text-slate-500">Loading admin dashboard...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-brand-bg text-brand-navy flex">
      <aside className="hidden lg:flex w-64 shrink-0 bg-white border-r border-slate-200 flex-col sticky top-0 h-screen">
        <div className="px-5 py-5 border-b border-slate-100 flex items-center gap-3">
          <img src={logo} alt="Remind Me" className="w-10 h-10 rounded-xl object-cover" />
          <div>
            <p className="font-bold leading-tight">Remind <span className="text-brand-emerald">Me</span></p>
            <p className="text-xs text-slate-500">Admin console</p>
          </div>
        </div>
        <nav className="p-3 space-y-1 flex-1">
          {TABS.map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              onClick={() => changeTab(key)}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition ${tab === key ? 'bg-brand-emerald/10 text-brand-emerald' : 'text-slate-600 hover:bg-slate-50'}`}
            >
              <Icon className="w-4 h-4" />
              <span className="flex-1 text-left">{label}</span>
              {navCount[key] > 0 && <span className="text-xs bg-slate-100 text-slate-600 rounded-full px-2 py-0.5">{navCount[key]}</span>}
            </button>
          ))}
        </nav>
        <div className="p-4 border-t border-slate-100">
          <div className="rounded-xl bg-brand-bg p-3 mb-3">
            <p className="text-sm font-semibold truncate">{account.name || 'Administrator'}</p>
            <p className="text-xs text-slate-500 truncate">{account.email || ''}</p>
          </div>
          <button onClick={logout} className="w-full flex items-center gap-2 px-3 py-2 text-sm text-slate-600 hover:text-red-600 hover:bg-red-50 rounded-lg"><LogOut className="w-4 h-4" />Logout</button>
        </div>
      </aside>

      <div className="flex-1 min-w-0">
        <header className="bg-white border-b border-slate-200 sticky top-0 z-10">
          <div className="max-w-7xl mx-auto px-4 py-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 lg:hidden">
              <img src={logo} alt="Remind Me" className="w-9 h-9 rounded-xl object-cover" />
              <div>
                <p className="font-bold text-sm">Remind <span className="text-brand-emerald">Me</span></p>
                <p className="text-xs text-slate-500">Admin console</p>
              </div>
            </div>
            <div className="hidden lg:block">
              <h1 className="text-xl font-bold">{TABS.find((item) => item.key === tab)?.label}</h1>
              <p className="text-xs text-slate-500">Live platform monitoring and management</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => loadStats(true)}
                disabled={refreshing}
                className="inline-flex items-center gap-2 px-3 py-2 text-sm text-slate-600 hover:text-brand-emerald hover:bg-emerald-50 rounded-lg disabled:opacity-60"
              >
                <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">Refresh</span>
              </button>
              <button onClick={logout} className="inline-flex items-center gap-2 px-3 py-2 text-sm text-slate-600 hover:text-red-600 hover:bg-red-50 rounded-lg lg:hidden"><LogOut className="w-4 h-4" /></button>
            </div>
          </div>
          <div className="lg:hidden px-4 pb-3 flex gap-2 overflow-x-auto">
            {TABS.map(({ key, label, icon: Icon }) => (
              <button
                key={key}
                onClick={() => changeTab(key)}
                className={`inline-flex items-center gap-2 px-3 py-2 rounded-lg text-xs whitespace-nowrap ${tab === key ? 'bg-brand-emerald text-white' : 'bg-slate-100 text-slate-600'}`}
              >
                <Icon className="w-3.5 h-3.5" />{label}
              </button>
            ))}
          </div>
        </header>

        <main className="max-w-7xl mx-auto px-4 py-6 space-y-6">
          {error && (
            <div className="flex items-center justify-between gap-3 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-3">
              <span className="flex items-center gap-2"><AlertCircle className="w-4 h-4" />{error}</span>
              <button onClick={() => loadStats(true)} className="font-semibold underline">Retry</button>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-2xl font-bold">Welcome back, {account.name || 'Admin'}</p>
              <p className="text-sm text-slate-500">Monitor growth, activity, reminders, and platform health from one place.</p>
            </div>
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              Auto-refresh every 60s
            </div>
          </div>

          {tab === 'overview' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <StatCard icon={Users} label="Total users" value={users.total || 0} hint={`+${users.newToday || 0} today`} />
                <StatCard icon={UserCheck} label="Active users" value={users.accessed || 0} hint={`${activationRate}% activation`} tone="bg-teal-50 text-brand-teal" />
                <StatCard icon={ListChecks} label="Total reminders" value={tasks.total || 0} hint={`${tasks.createdToday || 0} today`} tone="bg-amber-50 text-amber-600" />
                <StatCard icon={MessageSquare} label="SMS wait-list" value={waitlist.count || 0} hint="demand tracking" tone="bg-sky-50 text-sky-600" />
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard icon={TrendingUp} label="New this week" value={users.newWeek || 0} hint="last 7 days" tone="bg-emerald-50 text-brand-emerald" />
                <StatCard icon={CheckCircle2} label="Verified users" value={`${verifiedRate}%`} hint={`${users.verified || 0} verified`} tone="bg-teal-50 text-brand-teal" />
                <StatCard icon={Clock} label="Due today" value={tasks.dueToday || 0} hint="scheduled reminders" tone="bg-amber-50 text-amber-600" />
                <StatCard icon={CalendarDays} label="Completion rate" value={`${tasks.completionRate || 0}%`} hint={`${tasks.completed || 0} completed`} tone="bg-sky-50 text-sky-600" />
              </div>

              <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                <BarChart data={reminderSeries} title="Reminders created" subtitle="Last 7 days" />
                <BarChart data={userSeries} title="New users" subtitle="Last 7 days" />
              </div>

              <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                <div className="bg-white rounded-xl border border-slate-200 p-5">
                  <h2 className="font-semibold text-brand-navy mb-1">Reminder status</h2>
                  <p className="text-sm text-slate-500 mb-4">Current workflow distribution.</p>
                  <div className="space-y-4">
                    {statusRows.map((row) => (
                      <div key={row.status}>
                        <div className="flex justify-between text-sm mb-1">
                          <span className="capitalize text-slate-700">{row.status}</span>
                          <span className="text-slate-500">{row.count}</span>
                        </div>
                        <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden">
                          <div className={`h-full rounded-full ${row.status === 'completed' ? 'bg-brand-emerald' : row.status === 'cancelled' ? 'bg-red-400' : row.status === 'sent' ? 'bg-sky-500' : 'bg-amber-400'}`} style={{ width: `${(row.count / maxStatus) * 100}%` }} />
                        </div>
                      </div>
                    ))}
                    <div className="pt-2 text-xs text-slate-500 flex flex-wrap gap-4">
                      <span className="inline-flex items-center gap-1"><Mail className="w-3.5 h-3.5 text-brand-teal" />Email reminders: {tasks.email || 0}</span>
                      <span>Total completed: {tasks.completed || 0}</span>
                    </div>
                  </div>
                </div>

                <div className="bg-white rounded-xl border border-slate-200 p-5">
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <h2 className="font-semibold text-brand-navy">Recent activity</h2>
                      <p className="text-sm text-slate-500">Latest platform events.</p>
                    </div>
                    <Activity className="w-5 h-5 text-brand-emerald" />
                  </div>
                  <div className="space-y-3 max-h-72 overflow-auto pr-1">
                    {activity.map((item, index) => (
                      <div key={`${item.type}-${item.label}-${index}`} className="flex items-start gap-3 pb-3 border-b border-slate-100 last:border-0">
                        <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${item.type === 'login' ? 'bg-sky-50 text-sky-600' : item.type === 'reminder' ? 'bg-amber-50 text-amber-600' : 'bg-emerald-50 text-brand-emerald'}`}>
                          {item.type === 'login' ? <UserCheck className="w-4 h-4" /> : item.type === 'reminder' ? <ListChecks className="w-4 h-4" /> : <Users className="w-4 h-4" />}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium truncate">{item.label || '-'}</p>
                          <p className="text-xs text-slate-500 truncate">{item.type} {item.detail ? `• ${item.detail}` : ''}</p>
                        </div>
                        <p className="text-[11px] text-slate-400 whitespace-nowrap">{formatDate(item.created_at)}</p>
                      </div>
                    ))}
                    {!activity.length && <p className="text-sm text-slate-500">No activity recorded yet.</p>}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                <TableCard
                  title="Latest users"
                  subtitle="Newest registrations"
                  headers={['Name', 'Email', 'Joined']}
                  empty={!(stats?.usersList || []).length}
                  colSpan={3}
                  action={<button onClick={() => changeTab('users')} className="text-sm text-brand-emerald font-medium">View all</button>}
                >
                  {(stats?.usersList || []).slice(0, 5).map((user) => (
                    <tr key={user.id}>
                      <td className="px-5 py-3 font-medium">{user.name}</td>
                      <td className="px-5 py-3 text-slate-600">{user.email}</td>
                      <td className="px-5 py-3 text-slate-500">{formatDate(user.created_at)}</td>
                    </tr>
                  ))}
                </TableCard>

                <TableCard
                  title="Latest reminders"
                  subtitle="Newest tasks created"
                  headers={['Title', 'User', 'Status', 'Due']}
                  empty={!(stats?.remindersList || []).length}
                  colSpan={4}
                  action={<button onClick={() => changeTab('reminders')} className="text-sm text-brand-emerald font-medium">View all</button>}
                >
                  {(stats?.remindersList || []).slice(0, 5).map((item) => (
                    <tr key={item.id}>
                      <td className="px-5 py-3 font-medium max-w-44 truncate">{item.title}</td>
                      <td className="px-5 py-3 text-slate-600 max-w-40 truncate">{item.user_name || '-'}</td>
                      <td className="px-5 py-3"><Badge tone={statusTone(item.status)}>{item.status}</Badge></td>
                      <td className="px-5 py-3 text-slate-500">{formatDate(item.remind_at)}</td>
                    </tr>
                  ))}
                </TableCard>
              </div>
            </>
          )}

          {tab === 'users' && (
            <>
              <Toolbar search={query} setSearch={changeQuery} placeholder="Search name or email...">
                <select value={verifiedFilter} onChange={(event) => changeVerifiedFilter(event.target.value)} className={selectClass}>
                  <option value="all">All users</option>
                  <option value="verified">Verified</option>
                  <option value="unverified">Unverified</option>
                </select>
                <button onClick={() => downloadCsv('remindme-users.csv', filteredUsers)} className="inline-flex items-center gap-2 px-3 py-2.5 rounded-lg bg-brand-emerald text-white text-sm font-medium hover:bg-brand-teal">
                  <Download className="w-4 h-4" />Export
                </button>
              </Toolbar>
              <TableCard title="User directory" subtitle={`${filteredUsers.length} matching users`} headers={['Name', 'Email', 'Status', 'Logins', 'Last login', 'Joined']} empty={!filteredUsers.length} colSpan={6}>
                {pageRows(filteredUsers).map((user) => (
                  <tr key={user.id}>
                    <td className="px-5 py-3 font-medium">{user.name}</td>
                    <td className="px-5 py-3 text-slate-600">{user.email}</td>
                    <td className="px-5 py-3"><Badge tone={user.is_verified ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}>{user.is_verified ? 'Verified' : 'Unverified'}</Badge></td>
                    <td className="px-5 py-3 text-slate-600">{user.login_count || 0}</td>
                    <td className="px-5 py-3 text-slate-500">{formatDate(user.last_login_at)}</td>
                    <td className="px-5 py-3 text-slate-500">{formatDate(user.created_at)}</td>
                  </tr>
                ))}
              </TableCard>
            </>
          )}

          {tab === 'reminders' && (
            <>
              <Toolbar search={query} setSearch={changeQuery} placeholder="Search title, user, or email...">
                <select value={statusFilter} onChange={(event) => changeStatusFilter(event.target.value)} className={selectClass}>
                  <option value="all">All statuses</option>
                  <option value="pending">Pending</option>
                  <option value="sent">Sent</option>
                  <option value="completed">Completed</option>
                  <option value="cancelled">Cancelled</option>
                </select>
                <button onClick={() => downloadCsv('remindme-reminders.csv', filteredReminders)} className="inline-flex items-center gap-2 px-3 py-2.5 rounded-lg bg-brand-emerald text-white text-sm font-medium hover:bg-brand-teal">
                  <Download className="w-4 h-4" />Export
                </button>
              </Toolbar>
              <TableCard title="Reminder activity" subtitle={`${filteredReminders.length} matching reminders`} headers={['Title', 'User', 'Status', 'Channel', 'Due', 'Created']} empty={!filteredReminders.length} colSpan={6}>
                {pageRows(filteredReminders).map((item) => (
                  <tr key={item.id}>
                    <td className="px-5 py-3 font-medium max-w-52 truncate">{item.title}</td>
                    <td className="px-5 py-3 text-slate-600 max-w-48 truncate">{item.user_name || '-'}<span className="block text-xs text-slate-400 truncate">{item.user_email || ''}</span></td>
                    <td className="px-5 py-3"><Badge tone={statusTone(item.status)}>{item.status}</Badge></td>
                    <td className="px-5 py-3 text-slate-600 capitalize">{item.channel}</td>
                    <td className="px-5 py-3 text-slate-500">{formatDate(item.remind_at)}</td>
                    <td className="px-5 py-3 text-slate-500">{formatDate(item.created_at)}</td>
                  </tr>
                ))}
              </TableCard>
            </>
          )}

          {tab === 'waitlist' && (
            <>
              <Toolbar search={query} setSearch={changeQuery} placeholder="Search wait-list users...">
                <button onClick={() => downloadCsv('remindme-sms-waitlist.csv', filteredWaitlist)} className="inline-flex items-center gap-2 px-3 py-2.5 rounded-lg bg-brand-emerald text-white text-sm font-medium hover:bg-brand-teal">
                  <Download className="w-4 h-4" />Export
                </button>
              </Toolbar>
              <TableCard title="SMS wait-list users" subtitle={`${filteredWaitlist.length} matching users • ${waitlist.count || 0} total`} headers={['Name', 'Email', 'Joined']} empty={!filteredWaitlist.length} colSpan={3}>
                {pageRows(filteredWaitlist).map((item) => (
                  <tr key={item.id || item.email}>
                    <td className="px-5 py-3 font-medium">{item.name}</td>
                    <td className="px-5 py-3 text-slate-600">{item.email}</td>
                    <td className="px-5 py-3 text-slate-500">{formatDate(item.created_at)}</td>
                  </tr>
                ))}
              </TableCard>
            </>
          )}

          {tab === 'system' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <StatCard icon={Database} label="Database" value={health.database || 'Unknown'} hint="MySQL connection" tone="bg-emerald-50 text-brand-emerald" />
                <StatCard icon={Clock} label="Scheduler" value={health.scheduler || 'Unknown'} hint="reminder worker" tone="bg-teal-50 text-brand-teal" />
                <StatCard icon={MessageSquare} label="SMS" value={health.sms || 'Unknown'} hint="no active sending" tone="bg-sky-50 text-sky-600" />
                <StatCard icon={Server} label="Uptime" value={`${uptimeMinutes} min`} hint={health.checkedAt ? formatDate(health.checkedAt) : '-'} tone="bg-amber-50 text-amber-600" />
              </div>

              <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                <div className="bg-white rounded-xl border border-slate-200 p-5">
                  <div className="flex items-center gap-3 mb-4">
                    <div className="w-10 h-10 rounded-lg bg-emerald-50 text-brand-emerald flex items-center justify-center"><ShieldCheck className="w-5 h-5" /></div>
                    <div>
                      <h2 className="font-semibold">Admin session</h2>
                      <p className="text-sm text-slate-500">Signed-in administrator</p>
                    </div>
                  </div>
                  <dl className="space-y-3 text-sm">
                    <div className="flex justify-between gap-4"><dt className="text-slate-500">Name</dt><dd className="font-medium">{account.name || '-'}</dd></div>
                    <div className="flex justify-between gap-4"><dt className="text-slate-500">Email</dt><dd className="font-medium">{account.email || '-'}</dd></div>
                    <div className="flex justify-between gap-4"><dt className="text-slate-500">Role</dt><dd><Badge tone="bg-brand-emerald/10 text-brand-emerald">Admin</Badge></dd></div>
                    <div className="flex justify-between gap-4"><dt className="text-slate-500">API</dt><dd className="font-mono text-xs">{import.meta.env.VITE_API_URL || 'http://localhost:5000/api'}</dd></div>
                  </dl>
                </div>

                <div className="bg-white rounded-xl border border-slate-200 p-5">
                  <div className="flex items-center gap-3 mb-4">
                    <div className="w-10 h-10 rounded-lg bg-sky-50 text-sky-600 flex items-center justify-center"><Activity className="w-5 h-5" /></div>
                    <div>
                      <h2 className="font-semibold">Platform snapshot</h2>
                      <p className="text-sm text-slate-500">Current loaded data</p>
                    </div>
                  </div>
                  <dl className="space-y-3 text-sm">
                    <div className="flex justify-between gap-4"><dt className="text-slate-500">Users loaded</dt><dd className="font-medium">{stats?.usersList?.length || 0}</dd></div>
                    <div className="flex justify-between gap-4"><dt className="text-slate-500">Reminders loaded</dt><dd className="font-medium">{stats?.remindersList?.length || 0}</dd></div>
                    <div className="flex justify-between gap-4"><dt className="text-slate-500">Activity events</dt><dd className="font-medium">{activity.length}</dd></div>
                    <div className="flex justify-between gap-4"><dt className="text-slate-500">Email users</dt><dd className="font-medium">{users.email || 0}</dd></div>
                    <div className="flex justify-between gap-4"><dt className="text-slate-500">Google users</dt><dd className="font-medium">{users.google || 0}</dd></div>
                  </dl>
                </div>
              </div>
            </>
          )}

          {['users', 'reminders', 'waitlist'].includes(tab) && (
            <div className="flex items-center justify-between gap-3 text-sm text-slate-500">
              <span>Page {currentPage} of {pageCount}</span>
              <div className="flex gap-2">
                <button disabled={currentPage <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))} className="px-3 py-2 rounded-lg border border-slate-200 disabled:opacity-40 hover:bg-white">Previous</button>
                <button disabled={currentPage >= pageCount} onClick={() => setPage((value) => Math.min(pageCount, value + 1))} className="px-3 py-2 rounded-lg border border-slate-200 disabled:opacity-40 hover:bg-white">Next</button>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
