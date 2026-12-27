'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Users, Search, Shield } from 'lucide-react';
import { apiFetch } from '@/services/api';
import type { Player, TeamWithPlayers } from '@/types';

const ROLE_LABEL: Record<Player['role'], string> = {
  BATTER: 'Batter',
  BOWLER: 'Bowler',
  ALL_ROUNDER: 'All-Rounder',
  WICKET_KEEPER: 'Wicket-Keeper',
};

const ROLE_STYLE: Record<Player['role'], string> = {
  BATTER: 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300',
  BOWLER: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300',
  ALL_ROUNDER: 'bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300',
  WICKET_KEEPER: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300',
};

export default function TeamsPage() {
  const [teams, setTeams] = useState<TeamWithPlayers[]>([]);
  const [category, setCategory] = useState<'ALL' | 'IPL' | 'INTERNATIONAL'>('ALL');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<{ teams: TeamWithPlayers[] }>('/api/teams')
      .then((res) => setTeams(res.teams))
      .finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return teams.filter((t) => {
      if (category !== 'ALL' && t.category !== category) return false;
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        t.shortName.toLowerCase().includes(q) ||
        t.players.some((p) => p.name.toLowerCase().includes(q))
      );
    });
  }, [teams, category, query]);

  const iplCount = teams.filter((t) => t.category === 'IPL').length;
  const intlCount = teams.filter((t) => t.category === 'INTERNATIONAL').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Users className="h-6 w-6 text-cricket-600" />
            Teams &amp; Full Squads
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            All IPL franchises and ODI / T20I international teams with Captain (C), Vice-Captain (VC), Wicket-Keeper (WK), and player roles.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search team or player..."
              className="pl-9 pr-3 py-1.5 rounded-lg border border-slate-300 dark:border-navy-700 bg-white dark:bg-navy-900 text-xs w-52 focus:outline-none focus:ring-2 focus:ring-cricket-600"
            />
          </div>

          <div className="inline-flex rounded-xl bg-slate-200/70 dark:bg-navy-800 p-1 gap-1">
            {[
              { key: 'ALL', label: `All (${teams.length})` },
              { key: 'IPL', label: `IPL (${iplCount})` },
              { key: 'INTERNATIONAL', label: `ODI & T20I (${intlCount})` },
            ].map((tab) => (
              <button
                key={tab.key}
                onClick={() => setCategory(tab.key as typeof category)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                  category === tab.key
                    ? 'bg-white dark:bg-navy-900 text-cricket-600 shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-navy-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-64 rounded-xl bg-slate-200 dark:bg-navy-800 animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="card-surface p-10 text-center text-sm text-slate-500">
          No teams or players matched your search.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {filtered.map((team) => {
            const captain = team.players.find((p) => p.isCaptain);
            const vc = team.players.find((p) => p.isViceCaptain);
            return (
              <section key={team.id} className="card-surface overflow-hidden">
                <div
                  className="px-5 py-4 text-white flex items-center justify-between gap-3"
                  style={{ backgroundColor: team.primaryColor }}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="text-2xl">{team.flagEmoji}</span>
                    <div className="min-w-0">
                      <h2 className="font-extrabold text-base truncate">{team.name}</h2>
                      <p className="text-[11px] text-white/85 flex items-center gap-1.5">
                        <Shield className="h-3 w-3" />
                        {team.shortName} • {team.category === 'IPL' ? 'IPL Franchise' : 'ODI / T20I Team'} • {team.players.length} Players
                      </p>
                    </div>
                  </div>
                </div>

                {(captain || vc) && (
                  <div className="px-5 py-2.5 bg-slate-50 dark:bg-navy-800/70 border-b border-slate-100 dark:border-navy-800 flex flex-wrap gap-3 text-[11px]">
                    {captain && (
                      <span>
                        <strong className="text-accent-600 dark:text-blue-400">Captain (C):</strong> {captain.name}
                      </span>
                    )}
                    {vc && (
                      <span>
                        <strong className="text-amber-600 dark:text-amber-400">Vice-Captain (VC):</strong> {vc.name}
                      </span>
                    )}
                  </div>
                )}

                <ul className="divide-y divide-slate-100 dark:divide-navy-800 px-5">
                  {team.players.map((pl) => (
                    <li key={pl.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 font-semibold">
                          <span>{pl.name}</span>
                          {pl.isCaptain && (
                            <span className="px-1.5 py-0.5 rounded bg-accent-600 text-white text-[9px] font-bold">
                              C
                            </span>
                          )}
                          {pl.isViceCaptain && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-500 text-navy-900 text-[9px] font-bold">
                              VC
                            </span>
                          )}
                          {pl.isWicketKeeper && (
                            <span className="px-1.5 py-0.5 rounded bg-cricket-600 text-white text-[9px] font-bold">
                              WK
                            </span>
                          )}
                          <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${ROLE_STYLE[pl.role]}`}>
                            {ROLE_LABEL[pl.role]}
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-400 mt-0.5">
                          {pl.battingStyle} • {pl.bowlingStyle}
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
