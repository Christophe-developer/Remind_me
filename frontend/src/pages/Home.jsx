import { Link } from 'react-router-dom';
import { Bell, CalendarClock, MailCheck, ShieldCheck, ArrowRight } from 'lucide-react';
import logo from '../assets/logo.png';
import AdBanner from '../components/AdBanner';

const steps = [
  { icon: ShieldCheck, title: '1. Create your account', text: 'Register with your name and a valid email address so your reminders stay private.' },
  { icon: CalendarClock, title: '2. Add an event reminder', text: 'Set a title, message, recipient email, and one or more dates/times for the same event.' },
  { icon: MailCheck, title: '3. Get notified by email', text: 'Remind Me checks due reminders automatically and sends an email notification when the time is reached.' },
];

export default function Home() {
  return (
    <div className="min-h-screen bg-brand-bg text-brand-navy">
      <header className="border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="max-w-6xl mx-auto px-4 py-4 flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-3">
            <img src={logo} alt="Remind Me logo" className="w-25 h-25 rounded-xl object-cover" />
            <span className="text-2xl font-bold">Remind <span className="text-brand-emerald">Me</span></span>
          </Link>
          <div className="flex items-center gap-3">
            <Link to="/login" className="px-4 py-2 text-sm font-semibold text-slate-700 hover:text-brand-teal">Login</Link>
            <Link to="/register" className="px-4 py-2.5 text-sm font-semibold text-white bg-brand-emerald hover:bg-brand-teal rounded-lg">Get Started</Link>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-10 md:py-16 space-y-12">
        <section className="grid md:grid-cols-2 gap-10 items-center">
          <div>
            <p className="inline-flex items-center gap-2 text-sm font-semibold text-brand-teal bg-emerald-50 px-3 py-1 rounded-full mb-4">
              <Bell className="w-4 h-4" /> Never miss what matters
            </p>
            <h1 className="text-4xl md:text-5xl font-bold leading-tight text-brand-navy">
              Simple email reminders, <span className="text-brand-emerald">right on time</span>.
            </h1>
            <p className="mt-5 text-lg text-slate-600 max-w-xl">
              Remind Me is a multi-version technology support platform for teams working with technology.
              Create an account, add a reminder with the date and time, and our system automatically sends an
              email notification when the moment arrives. You can even schedule one event on multiple dates.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/register" className="inline-flex items-center gap-2 px-6 py-3 bg-brand-emerald hover:bg-brand-teal text-white font-semibold rounded-lg">
                Create free account <ArrowRight className="w-4 h-4" />
              </Link>
              <Link to="/login" className="inline-flex items-center gap-2 px-6 py-3 bg-white border border-slate-300 text-slate-700 font-semibold rounded-lg hover:bg-slate-50">
                I have an account
              </Link>
            </div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
            <div className="flex items-center gap-3 mb-5">
              <img src={logo} alt="Remind Me" className="w-12 h-12 rounded-xl object-cover" />
              <div>
                <p className="font-bold text-brand-navy">Remind Me</p>
                <p className="text-sm text-slate-500">Your personal reminder assistant</p>
              </div>
            </div>
            <div className="space-y-3">
              {steps.map(({ icon: Icon, title, text }) => (
                <div key={title} className="flex gap-4 p-4 rounded-xl bg-brand-bg border border-slate-100">
                  <div className="w-10 h-10 rounded-lg bg-emerald-50 text-brand-emerald flex items-center justify-center shrink-0">
                    <Icon className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="font-semibold text-brand-navy">{title}</p>
                    <p className="text-sm text-slate-600 mt-1">{text}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        <AdBanner slot="home-banner" />

        <section className="bg-white rounded-2xl border border-slate-200 p-6 md:p-8">
          <h2 className="text-2xl font-bold text-brand-navy mb-3">How Remind Me works</h2>
          <p className="text-slate-600 max-w-3xl">
            Remind Me is built for students, busy people, and technology teams who don't want to forget
            important deadlines. After you sign in, you get your own private dashboard where you can create
            reminders, choose the email to notify, and schedule one event for multiple dates. Our background
            scheduler checks every minute and sends the email automatically when a reminder is due.
          </p>
        </section>
      </main>

      <footer className="border-t border-slate-200 py-6">
        <div className="max-w-6xl mx-auto px-4 text-sm text-slate-500 flex flex-col sm:flex-row gap-2 justify-between">
          <span>© 2026 Remind Me. </span>
          <span></span>
        </div>
      </footer>
    </div>
  );
}
