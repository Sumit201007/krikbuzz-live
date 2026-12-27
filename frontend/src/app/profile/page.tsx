'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { LogOut, Trophy, Target, User } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { apiFetch } from '@/services/api';

interface ProfileData {
  stats: { totalPoints: number; correctPredictions: number; totalPredictions: number; accuracy: number };
  recentPredictions: Array<{
    id: string;
    innings: number;
    over: number;
    bucket: string;
    status: string;
    pointsAwarded: number;
    match: { id: string; title: string };
  }>;
}

export default function ProfilePage() {
  const { user, loading, logout } = useAuth();
  const [data, setData] = useState<ProfileData | null>(null);

  useEffect(() => {
    if (!user) return;
    apiFetch<ProfileData>('/api/auth/me')
      .then(setData)
      .catch(() => {});
  }, [user]);

  if (loading) {
    return <div className="h-40 rounded-xl bg-slate-200 dark:bg-navy-800 animate-pulse" />;
  }

  if (!user) {
    return (
      <div className="max-w-md mx-auto card-surface p-8 text-center space-y-4">
        <User className="h-10 w-10 mx-auto text-slate-400" />
        <h1 className="text-xl font-bold">Sign in to view your profile</h1>
        <p className="text-xs text-slate-500">Track your prediction accuracy, points, and match history.</p>
        <Link
          href="/auth"
          className="inline-flex px-5 py-2.5 rounded-lg bg-cricket-600 text-white text-sm font-bold hover:bg-cricket-700"
        >
          Sign In / Create Account
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="card-surface p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="h-14 w-14 rounded-full bg-cricket-600 text-white text-xl font-extrabold flex items-center justify-center">
            {user.name.slice(0, 1).toUpperCase()}
          </div>
          <div>
            <h1 className="text-xl font-bold">{user.name}</h1>
            <p className="text-xs text-slate-500">{user.email}</p>
            <span className="inline-block mt-1 text-[10px] font-bold px-2 py-0.5 rounded bg-accent-600/15 text-accent-600 dark:text-blue-400">
              {user.role}
            </span>
          </div>
        </div>
        <button
          onClick={logout}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-red-200 dark:border-red-800 text-red-600 text-xs font-semibold hover:bg-red-50 dark:hover:bg-red-900/20"
        >
          <LogOut className="h-4 w-4" /> Logout
        </button>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {[
          { label: 'Total Points', value: data?.stats.totalPoints ?? 0, icon: Trophy },
          { label: 'Correct Picks', value: data?.stats.correctPredictions ?? 0, icon: Target },
          { label: 'Total Picks', value: data?.stats.totalPredictions ?? 0, icon: Target },
          { label: 'Accuracy', value: `${data?.stats.accuracy ?? 0}%`, icon: Trophy },
        ].map((s) => (
          <div key={s.label} className="card-surface p-4 text-center space-y-1">
            <div className="text-[11px] text-slate-400 uppercase font-semibold">{s.label}</div>
            <div className="text-2xl font-extrabold tabular-nums">{s.value}</div>
          </div>
        ))}
      </div>

      <div className="card-surface p-5 space-y-3">
        <h2 className="font-bold text-base">Recent Predictions</h2>
        {!data || data.recentPredictions.length === 0 ? (
          <p className="text-xs text-slate-500">You have not made any predictions yet.</p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-navy-800">
            {data.recentPredictions.map((p) => (
              <div key={p.id} className="py-2.5 flex items-center justify-between text-xs">
                <div>
                  <Link href={`/matches/${p.match.id}`} className="font-semibold hover:text-cricket-600">
                    {p.match.title}
                  </Link>
                  <div className="text-[11px] text-slate-400">
                    Inn {p.innings} • Over {p.over} • Pick: {p.bucket}
                  </div>
                </div>
                <span className="font-bold">
                  {p.status === 'SCORED' ? `${p.pointsAwarded} pts` : p.status}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
