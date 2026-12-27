'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Lock, Target, CheckCircle2, XCircle, Clock } from 'lucide-react';
import { apiFetch, ApiError } from '@/services/api';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/useToast';
import type { PredictionRecord } from '@/types';

const BUCKETS = [
  { value: '0-5', label: '0–5 Runs', desc: 'Tight over / Wickets' },
  { value: '6-10', label: '6–10 Runs', desc: 'Steady rotation' },
  { value: '11+', label: '11+ Runs', desc: 'Big hitting over' },
] as const;

export function PredictionsPanel({ matchId, refreshSignal }: { matchId: string; refreshSignal?: number }) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [innings, setInnings] = useState(1);
  const [over, setOver] = useState(2);
  const [totalOvers, setTotalOvers] = useState(20);
  const [bucket, setBucket] = useState<'0-5' | '6-10' | '11+'>('6-10');
  const [predictions, setPredictions] = useState<PredictionRecord[]>([]);
  const [nextOpenOver, setNextOpenOver] = useState(2);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await apiFetch<{
        currentInnings: number;
        totalOvers: number;
        nextOpenOver: number;
        predictions: PredictionRecord[];
      }>(`/api/matches/${matchId}/predictions`);
      setInnings(res.currentInnings);
      setTotalOvers(res.totalOvers);
      setNextOpenOver(res.nextOpenOver);
      setOver((prev) => (prev < res.nextOpenOver ? res.nextOpenOver : prev));
      setPredictions(res.predictions);
    } catch {
      // Ignore transient load error
    } finally {
      setLoading(false);
    }
  }, [matchId]);

  useEffect(() => {
    void load();
  }, [load, user, refreshSignal]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSubmitting(true);
    try {
      await apiFetch(`/api/matches/${matchId}/predictions`, {
        method: 'POST',
        body: JSON.stringify({ innings, over, bucket }),
      });
      toast('Prediction locked in!', `Innings ${innings}, Over ${over}: ${bucket} runs`, 'success');
      await load();
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Could not submit prediction.';
      toast('Prediction rejected', msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="card-surface p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-bold text-base flex items-center gap-2">
              <Target className="h-4 w-4 text-cricket-600" />
              Over Run Predictor
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Predict how many runs will be scored in an upcoming over. Correct picks earn <strong>10 points</strong>.
            </p>
          </div>
          <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300 flex items-center gap-1">
            <Lock className="h-3 w-3" /> Next open: Over {nextOpenOver}
          </span>
        </div>

        {!user ? (
          <div className="rounded-lg border border-dashed border-slate-300 dark:border-navy-700 p-5 text-center space-y-2">
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Sign in to submit predictions and climb the live leaderboard.
            </p>
            <Link
              href="/auth"
              className="inline-flex px-4 py-2 rounded-lg bg-cricket-600 text-white text-xs font-semibold hover:bg-cricket-700"
            >
              Sign In to Predict
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">Innings</label>
                <select
                  value={innings}
                  onChange={(e) => setInnings(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 dark:border-navy-700 bg-transparent px-3 py-2 text-sm"
                >
                  <option value={1}>Innings 1</option>
                  <option value={2}>Innings 2</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">Over #</label>
                <input
                  type="number"
                  min={1}
                  max={totalOvers}
                  value={over}
                  onChange={(e) => setOver(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 dark:border-navy-700 bg-transparent px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {BUCKETS.map((b) => (
                <button
                  key={b.value}
                  type="button"
                  onClick={() => setBucket(b.value)}
                  className={`p-4 rounded-xl border text-left transition ${
                    bucket === b.value
                      ? 'border-cricket-600 bg-cricket-50 dark:bg-cricket-600/20 ring-2 ring-cricket-600/30'
                      : 'border-slate-200 dark:border-navy-700 hover:border-cricket-400'
                  }`}
                >
                  <div className="font-bold text-base">{b.label}</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">{b.desc}</div>
                </button>
              ))}
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2.5 rounded-lg bg-cricket-600 hover:bg-cricket-700 disabled:opacity-50 text-white text-sm font-bold transition"
            >
              {submitting ? 'Submitting...' : `Lock Prediction (${bucket} runs in Over ${over})`}
            </button>
          </form>
        )}
      </div>

      {/* User prediction history */}
      <div className="card-surface p-5 space-y-3">
        <h4 className="font-bold text-sm">Your Predictions ({predictions.length})</h4>
        {loading ? (
          <div className="h-16 bg-slate-100 dark:bg-navy-800 rounded-lg animate-pulse" />
        ) : predictions.length === 0 ? (
          <p className="text-xs text-slate-500">
            {user ? 'No predictions submitted for this match yet.' : 'Sign in to view your prediction history.'}
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {predictions.map((p) => (
              <div
                key={p.id}
                className="p-3.5 rounded-lg border border-slate-200 dark:border-navy-700 bg-slate-50/70 dark:bg-navy-800/40 space-y-1.5"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold">
                    Inn {p.innings} • Over {p.over}
                  </span>
                  {p.status === 'SCORED' ? (
                    p.isCorrect ? (
                      <span className="inline-flex items-center gap-1 text-cricket-600 font-bold">
                        <CheckCircle2 className="h-3.5 w-3.5" /> +10 pts
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-red-500 font-semibold">
                        <XCircle className="h-3.5 w-3.5" /> 0 pts
                      </span>
                    )
                  ) : p.status === 'LOCKED' ? (
                    <span className="inline-flex items-center gap-1 text-amber-600 font-semibold">
                      <Lock className="h-3 w-3" /> Locked
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-blue-600 font-semibold">
                      <Clock className="h-3 w-3" /> Open
                    </span>
                  )}
                </div>
                <div className="text-xs text-slate-600 dark:text-slate-300">
                  Pick: <span className="font-bold">{p.bucket} runs</span>
                  {p.actualRuns !== null && (
                    <span className="ml-2 text-slate-500">• Actual: {p.actualRuns} runs</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
