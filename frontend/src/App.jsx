import { BrowserRouter, Routes, Route, Navigate, Outlet } from 'react-router-dom';
import { useState } from 'react';
import Sidebar from './components/Sidebar';
import Navbar from './components/Navbar';
import Dashboard from './pages/Dashboard';
import History from './pages/History';
import Settings from './pages/Settings';
import Home from './pages/Home';
import Login from './pages/Login';
import Register from './pages/Register';
import VerifyEmail from './pages/VerifyEmail';
import AdminLogin from './pages/AdminLogin';
import AdminDashboard from './pages/AdminDashboard';
import ProtectedRoute from './components/ProtectedRoute';
import AdminRoute from './components/AdminRoute';
import companyLogo from './assets/company-logo.png';

function CompanyFooter() {
  return (
    <footer className="fixed bottom-0 left-0 right-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center justify-center gap-2 px-4 py-2.5">
        <img src={companyLogo} alt="Company logo" className="h-7 w-auto max-w-32 object-contain rounded-full" />
        <span className="text-xs font-medium text-slate-600 sm:text-sm">Developed by mult version technology team</span>
      </div>
    </footer>
  );
}

function AppLayout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const openNew = () => window.dispatchEvent(new CustomEvent('open-reminder-modal'));

  return (
    <div className="min-h-screen bg-brand-bg text-brand-navy">
      <Sidebar onNew={openNew} className="hidden md:flex md:fixed md:inset-y-0" />
      {mobileOpen && <div className="fixed inset-0 z-40 bg-slate-900/40 md:hidden" onClick={() => setMobileOpen(false)} />}
      <div className={`md:hidden fixed inset-y-0 left-0 z-50 transform transition-transform ${mobileOpen ? 'translate-x-0' : '-translate-x-full'}`}>
        <Sidebar onNew={() => { setMobileOpen(false); openNew(); }} className="flex" />
      </div>
      <div className="md:ml-60 min-h-screen flex flex-col">
        <Navbar title="Remind Me" onMenu={() => setMobileOpen(true)} />
        <main className="flex-1 p-4 md:p-8">
          <div className="max-w-6xl mx-auto">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <div className="min-h-screen pb-12">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/verify-email" element={<VerifyEmail />} />
          <Route path="/admin/login" element={<AdminLogin />} />
          <Route path="/admin/dashboard" element={<AdminRoute><AdminDashboard /></AdminRoute>} />
          <Route element={<ProtectedRoute><AppLayout /></ProtectedRoute>}>
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/history" element={<History />} />
            <Route path="/settings" element={<Settings />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        <CompanyFooter />
      </div>
    </BrowserRouter>
  );
}