'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Home,
  Radio,
  CalendarClock,
  CheckCircle2,
  Target,
  Trophy,
  Users,
  Bot,
  MessageSquare,
  User,
  ShieldCheck,
  Sun,
  Moon,
  Bell,
  BellOff,
  LogOut,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/useToast';

const NAV_ITEMS = [
  { href: '/', label: 'Home', icon: Home },
  { href: '/matches?tab=LIVE', matchPath: '/matches', label: 'Live Matches', icon: Radio },
  { href: '/matches?tab=UPCOMING', label: 'Upcoming', icon: CalendarClock },
  { href: '/matches?tab=COMPLETED', label: 'Results', icon: CheckCircle2 },
  { href: '/teams', label: 'Teams & Squads', icon: Users },
  { href: '/predictions', label: 'Predictions', icon: Target },
  { href: '/leaderboard', label: 'Leaderboard', icon: Trophy },
  { href: '/assistant', label: 'AI Assistant', icon: Bot },
  { href: '/chat', label: 'Fan Chat', icon: MessageSquare },
  { href: '/profile', label: 'Profile', icon: User },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const { toast } = useToast();
  const [dark, setDark] = useState(false);
  const [notifEnabled, setNotifEnabled] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem('krikbuzz_theme');
    const prefersDark = saved === 'dark' || (!saved && window.matchMedia('(prefers-color-scheme: dark)').matches);
    setDark(prefersDark);
    document.documentElement.classList.toggle('dark', prefersDark);

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
    if (typeof Notification !== 'undefined') {
      setNotifEnabled(Notification.permission === 'granted');
    }
  }, []);

  const toggleTheme = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle('dark', next);
    localStorage.setItem('krikbuzz_theme', next ? 'dark' : 'light');
  };

  const toggleNotifications = async () => {
    if (typeof Notification === 'undefined') {
      toast('Notifications unavailable', 'Your browser does not support desktop push notifications.', 'info');
      return;
    }
    if (Notification.permission === 'granted') {
      setNotifEnabled((v) => !v);
      toast('Notification preference updated');
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm === 'granted') {
      setNotifEnabled(true);
      toast('Live alerts enabled', 'You will be notified for wickets, innings breaks, and results.', 'success');
    } else {
      toast('Permission denied', 'Enable notifications in browser settings to receive wicket alerts.', 'error');
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] dark:bg-[#0B1120] text-[#111827] dark:text-slate-100">
      {/* Top Desktop & Mobile Header */}
      <header className="sticky top-0 z-40 h-16 bg-navy-900 text-white border-b border-navy-700/80 shadow-sm">
        <div className="max-w-[1440px] mx-auto h-full px-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link href="/" className="flex items-center gap-2.5 group">
              <div className="h-9 w-9 rounded-lg bg-cricket-600 flex items-center justify-center shadow-inner font-extrabold text-white tracking-tight">
                KB
              </div>
              <div className="leading-tight">
                <div className="font-bold text-base tracking-tight flex items-center gap-1.5">
                  Krikbuzz <span className="text-cricket-500">Live</span>
                </div>
                <p className="text-[10px] text-slate-300 hidden sm:block">Every Ball. Every Moment. Powered by AI.</p>
              </div>
            </Link>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/matches/demo"
              className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-red-600/20 border border-red-500/40 px-3 py-1 text-xs font-semibold text-red-300 hover:bg-red-600/30 transition"
            >
              <span className="h-2 w-2 rounded-full bg-red-500 live-pulse" />
              Watch Demo Live
            </Link>

            <button
              onClick={toggleNotifications}
              aria-label="Toggle wicket alerts"
              className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-navy-800 transition"
              title="Wicket & match alerts"
            >
              {notifEnabled ? <Bell className="h-4 w-4 text-cricket-500" /> : <BellOff className="h-4 w-4" />}
            </button>

            <button
              onClick={toggleTheme}
              aria-label="Toggle dark mode"
              className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-navy-800 transition"
              title={dark ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {dark ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
            </button>

            {user?.role === 'ADMIN' && (
              <Link
                href="/admin"
                className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-accent-600 hover:bg-accent-700 text-xs font-semibold text-white transition"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                Admin
              </Link>
            )}

            {user ? (
              <div className="flex items-center gap-2 pl-2 border-l border-navy-700">
                <Link href="/profile" className="hidden sm:block text-right leading-tight">
                  <div className="text-xs font-semibold text-white">{user.name}</div>
                  <div className="text-[10px] text-cricket-400 font-medium">{user.role}</div>
                </Link>
                <button
                  onClick={logout}
                  aria-label="Logout"
                  className="p-2 rounded-lg text-slate-300 hover:text-red-400 hover:bg-navy-800 transition"
                  title="Logout"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <Link
                  href="/auth"
                  className="px-3.5 py-1.5 rounded-lg bg-cricket-600 hover:bg-cricket-700 text-xs font-semibold text-white transition"
                >
                  Sign In
                </Link>
              </div>
            )}
          </div>
        </div>
      </header>

      <div className="flex-1 max-w-[1440px] w-full mx-auto flex">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:flex flex-col w-60 shrink-0 border-r border-slate-200 dark:border-navy-800 bg-white dark:bg-navy-900/60 p-3 gap-1 sticky top-16 h-[calc(100vh-4rem)] overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive =
              item.href === '/'
                ? pathname === '/'
                : pathname === item.href.split('?')[0] && !item.href.includes('?');
            return (
              <Link
                key={item.label}
                href={item.href}
                className={cn(
                  'flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition',
                  isActive
                    ? 'bg-cricket-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-navy-800'
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {item.label}
              </Link>
            );
          })}

          {user?.role === 'ADMIN' && (
            <Link
              href="/admin"
              className={cn(
                'flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition mt-2 border-t border-slate-200 dark:border-navy-800 pt-3',
                pathname === '/admin'
                  ? 'bg-accent-600 text-white shadow-sm'
                  : 'text-accent-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-navy-800'
              )}
            >
              <ShieldCheck className="h-4 w-4 shrink-0" />
              Admin Dashboard
            </Link>
          )}

          <div className="mt-auto p-3 rounded-xl bg-navy-900 text-white text-xs space-y-1.5 border border-navy-700">
            <div className="flex items-center gap-1.5 font-semibold text-cricket-400">
              <span className="h-2 w-2 rounded-full bg-cricket-500 live-pulse" />
              Simulated Engine Active
            </div>
            <p className="text-slate-300 leading-relaxed">
              Match <code className="text-white font-mono">demo</code> delivers real-time balls every 3s via WebSockets.
            </p>
          </div>
        </aside>

        {/* Main Content */}
        <main className="flex-1 min-w-0 p-4 sm:p-6 pb-24 lg:pb-8">{children}</main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile Navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 h-16 bg-white dark:bg-navy-900 border-t border-slate-200 dark:border-navy-800 flex items-center justify-around px-1"
      >
        {[
          { href: '/', label: 'Home', icon: Home },
          { href: '/matches/demo', label: 'Live', icon: Radio },
          { href: '/predictions', label: 'Predict', icon: Target },
          { href: '/assistant', label: 'AI Ask', icon: Bot },
          { href: '/profile', label: 'Profile', icon: User },
        ].map((item) => {
          const Icon = item.icon;
          const active = pathname === item.href || (item.href === '/matches/demo' && pathname.startsWith('/matches'));
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                'flex flex-col items-center justify-center gap-1 px-2 py-1 rounded-lg text-[10px] font-medium transition',
                active ? 'text-cricket-600 dark:text-cricket-400' : 'text-slate-500 dark:text-slate-400'
              )}
            >
              <Icon className="h-5 w-5" />
              {item.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
