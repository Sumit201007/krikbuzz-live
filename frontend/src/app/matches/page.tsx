'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { apiFetch } from '@/services/api';
import { MatchCard } from '@/components/MatchCard';
import type { MatchSummary } from '@/types';

const STATUS_TABS = [
  { key: 'ALL', label: 'All' },
  { key: 'LIVE', label: 'Live' },
  { key: 'UPCOMING', label: 'Upcoming' },
  { key: 'COMPLETED', label: 'Results' },
] as const;

const SERIES_FILTERS = [
  { key: 'ALL', label: 'All Formats' },
  { key: 'IPL', label: 'IPL' },
  { key: 'ODI', label: 'ODI' },
  { key: 'T20I', label: 'T20I' },
] as const;

function MatchesListInner() {
  const params = useSearchParams();
  const initialTab = params.get('tab')?.toUpperCase() || 'ALL';
  const [tab, setTab] = useState<string>(initialTab);
  const [seriesFilter, setSeriesFilter] = useState<string>('ALL');
  const [matches, setMatches] = useState<MatchSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const q = params.get('tab')?.toUpperCase();
    if (q && ['ALL', 'LIVE', 'UPCOMING', 'COMPLETED'].includes(q)) setTab(q);
  }, [params]);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const qs = new URLSearchParams();
        if (tab !== 'ALL') qs.set('status', tab);
        if (seriesFilter === 'IPL') qs.set('category', 'IPL');
        else if (seriesFilter === 'ODI') qs.set('format', 'ODI');
        else if (seriesFilter === 'T20I') {
          qs.set('category', 'INTERNATIONAL');
          qs.set('format', 'T20');
        }
        const queryStr = qs.toString();
        const res = await apiFetch<{ matches: MatchSummary[] }>(`/api/matches${queryStr ? `?${queryStr}` : ''}`);
        setMatches(res.matches);
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, [tab, seriesFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Matches</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Browse IPL, ODI, and T20I live matches, upcoming fixtures, and completed results.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl bg-slate-200/70 dark:bg-navy-800 p-1 gap-1">
            {SERIES_FILTERS.map((f) => (
              <button
                key={f.key}
                onClick={() => setSeriesFilter(f.key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                  seriesFilter === f.key
                    ? 'bg-white dark:bg-navy-900 text-accent-600 shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-navy-900'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
          <div className="inline-flex rounded-xl bg-slate-200/70 dark:bg-navy-800 p-1 gap-1">
            {STATUS_TABS.map((t) => (
              <button
                key={t.key}
                onClick={() => setTab(t.key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                  tab === t.key
                    ? 'bg-white dark:bg-navy-900 text-cricket-600 shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-navy-900'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-44 rounded-xl bg-slate-200 dark:bg-navy-800 animate-pulse" />
          ))}
        </div>
      ) : matches.length === 0 ? (
        <div className="card-surface p-10 text-center text-sm text-slate-500">
          No matches found in this category.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {matches.map((m) => (
            <MatchCard key={m.id} match={m} />
          ))}
        </div>
      )}
    </div>
  );
}

export default function MatchesPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-slate-500">Loading matches...</div>}>
      <MatchesListInner />
    </Suspense>
  );
}
