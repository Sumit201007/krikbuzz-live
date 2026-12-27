'use client';

import React, { useEffect, useState } from 'react';
import { apiFetch } from '@/services/api';
import { PredictionsPanel } from '@/features/match/PredictionsPanel';
import type { MatchSummary } from '@/types';

export default function PredictionsPage() {
  const [matches, setMatches] = useState<MatchSummary[]>([]);
  const [selectedMatchId, setSelectedMatchId] = useState('demo');

  useEffect(() => {
    apiFetch<{ matches: MatchSummary[] }>('/api/matches')
      .then((res) => {
        const live = res.matches.filter((m) => m.status !== 'COMPLETED');
        setMatches(live);
        if (live.length > 0 && !live.some((m) => m.id === 'demo')) {
          setSelectedMatchId(live[0].id);
        }
      })
      .catch(() => {});
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Match Predictions</h1>
          <p className="text-sm text-slate-500">
            Lock your over-by-over run bucket picks before delivery one. Earn 10 points per correct prediction.
          </p>
        </div>
        <select
          value={selectedMatchId}
          onChange={(e) => setSelectedMatchId(e.target.value)}
          className="rounded-lg border border-slate-300 dark:border-navy-700 bg-white dark:bg-navy-900 px-3 py-2 text-xs font-semibold"
        >
          {matches.map((m) => (
            <option key={m.id} value={m.id}>
              {m.title} ({m.status})
            </option>
          ))}
        </select>
      </div>

      <PredictionsPanel matchId={selectedMatchId} />
    </div>
  );
}
