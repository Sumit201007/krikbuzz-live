'use client';

import React, { useEffect, useState } from 'react';
import { Trophy, Medal } from 'lucide-react';
import { apiFetch } from '@/services/api';
import { useAuth } from '@/hooks/useAuth';
import type { LeaderboardEntry } from '@/types';

const PERIODS = ['DAILY', 'WEEKLY', 'OVERALL'] as const;

export default function LeaderboardPage() {
  const { user } = useAuth();
  const [period, setPeriod] = useState<typeof PERIODS[number]>('OVERALL');
  const [scope, setScope] = useState<'GLOBAL' | 'demo'>('GLOBAL');
  const [rows, setRows] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const path =
          scope === 'GLOBAL'
            ? `/api/leaderboard?period=${period}`
            : `/api/matches/demo/leaderboard?period=${period}`;
        const res = await apiFetch<{ leaderboard: LeaderboardEntry[] }>(path);
        setRows(res.leaderboard);
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, [period, scope]);

  const top3 = rows.slice(0, 3);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Trophy className="h-6 w-6 text-amber-500" />
            Predictor Leaderboard
          </h1>
          <p className="text-sm text-slate-500">Live rankings calculated automatically after every completed over.</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg bg-slate-200/70 dark:bg-navy-800 p-1 gap-1">
            {(['GLOBAL', 'demo'] as const).map((s) => (
              <button
                key={s}
                onClick={() => setScope(s)}
                className={`px-3 py-1 rounded-md text-xs font-semibold transition ${
                  scope === s ? 'bg-white dark:bg-navy-900 text-cricket-600 shadow-sm' : 'text-slate-500'
                }`}
              >
                {s === 'GLOBAL' ? 'Global' : 'Demo Match'}
              </button>
            ))}
          </div>

          <div className="inline-flex rounded-lg bg-slate-200/70 dark:bg-navy-800 p-1 gap-1">
            {PERIODS.map((p) => (
              <button
                key={p}
                onClick={() => setPeriod(p)}
                className={`px-3 py-1 rounded-md text-xs font-semibold transition ${
                  period === p ? 'bg-white dark:bg-navy-900 text-accent-600 shadow-sm' : 'text-slate-500'
                }`}
              >
                {p}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Top 3 Podium Cards */}
      {!loading && top3.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {top3.map((entry) => (
            <div
              key={entry.userId}
              className={`card-surface p-5 text-center space-y-2 border-2 ${
                entry.rank === 1
                  ? 'border-amber-400 bg-amber-50/40 dark:bg-amber-900/10'
                  : entry.rank === 2
                  ? 'border-slate-300 dark:border-slate-600'
                  : 'border-amber-700/60'
              }`}
            >
              <Medal
                className={`h-8 w-8 mx-auto ${
                  entry.rank === 1 ? 'text-amber-500' : entry.rank === 2 ? 'text-slate-400' : 'text-amber-700'
                }`}
              />
              <div className="text-xs font-bold uppercase text-slate-400">Rank #{entry.rank}</div>
              <div className="text-lg font-extrabold">{entry.username}</div>
              <div className="text-2xl font-black text-cricket-600 tabular-nums">{entry.totalPoints} pts</div>
              <div className="text-xs text-slate-500">
                {entry.correctPredictions}/{entry.totalPredictions} correct ({entry.accuracy}%)
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Full Rankings Table */}
      <div className="card-surface overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 dark:bg-navy-800 text-xs uppercase text-slate-500">
              <tr>
                <th className="py-3 px-4">Rank</th>
                <th className="py-3 px-4">Username</th>
                <th className="py-3 px-4 text-right">Points</th>
                <th className="py-3 px-4 text-right">Correct</th>
                <th className="py-3 px-4 text-right">Total</th>
                <th className="py-3 px-4 text-right">Accuracy</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-navy-800">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-xs text-slate-400">Loading leaderboard...</td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-xs text-slate-400">No scored predictions yet.</td>
                </tr>
              ) : (
                rows.map((r) => {
                  const isMe = user?.id === r.userId;
                  return (
                    <tr
                      key={r.userId}
                      className={isMe ? 'bg-cricket-50 dark:bg-cricket-600/20 font-semibold' : ''}
                    >
                      <td className="py-3 px-4 font-bold tabular-nums">#{r.rank}</td>
                      <td className="py-3 px-4">
                        {r.username}
                        {isMe && (
                          <span className="ml-2 text-[10px] px-1.5 py-0.5 rounded bg-cricket-600 text-white font-bold">
                            YOU
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-extrabold text-cricket-600 dark:text-cricket-400 tabular-nums">
                        {r.totalPoints}
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums">{r.correctPredictions}</td>
                      <td className="py-3 px-4 text-right tabular-nums">{r.totalPredictions}</td>
                      <td className="py-3 px-4 text-right tabular-nums">{r.accuracy}%</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
