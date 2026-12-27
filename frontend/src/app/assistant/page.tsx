'use client';

import React, { useEffect, useState } from 'react';
import { apiFetch } from '@/services/api';
import { AskMatchPanel } from '@/features/match/AskMatchPanel';
import type { MatchSummary } from '@/types';

export default function AssistantPage() {
  const [matches, setMatches] = useState<MatchSummary[]>([]);
  const [matchId, setMatchId] = useState('demo');

  useEffect(() => {
    apiFetch<{ matches: MatchSummary[] }>('/api/matches')
      .then((res) => setMatches(res.matches))
      .catch(() => {});
  }, []);

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">AI Cricket Assistant</h1>
          <p className="text-sm text-slate-500">
            Ask grounded statistical questions with text or voice. Zero hallucinated stats.
          </p>
        </div>
        <select
          value={matchId}
          onChange={(e) => setMatchId(e.target.value)}
          className="rounded-lg border border-slate-300 dark:border-navy-700 bg-white dark:bg-navy-900 px-3 py-2 text-xs font-semibold"
        >
          {matches.map((m) => (
            <option key={m.id} value={m.id}>
              {m.title}
            </option>
          ))}
        </select>
      </div>

      <AskMatchPanel matchId={matchId} />
    </div>
  );
}
