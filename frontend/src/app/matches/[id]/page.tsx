'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeft,
  Radio,
  Sparkles,
  Wifi,
  WifiOff,
  BarChart3,
  Users,
  MessageSquare,
  Target,
  Bot,
  FileText,
  List,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { apiFetch } from '@/services/api';
import { useMatchSocket } from '@/hooks/useMatchSocket';
import { useToast } from '@/hooks/useToast';
import { PredictionsPanel } from '@/features/match/PredictionsPanel';
import { FanChatPanel } from '@/features/match/FanChatPanel';
import { AskMatchPanel } from '@/features/match/AskMatchPanel';
import type { BallData, ChatMsg, MatchDetail } from '@/types';

const MATCH_TABS = [
  { key: 'summary', label: 'Summary', icon: BarChart3 },
  { key: 'commentary', label: 'Commentary', icon: List },
  { key: 'scorecard', label: 'Scorecard', icon: FileText },
  { key: 'squads', label: 'Playing XI', icon: Users },
  { key: 'predictions', label: 'Predictions', icon: Target },
  { key: 'chat', label: 'Fan Chat', icon: MessageSquare },
  { key: 'ai', label: 'AI Insights', icon: Bot },
] as const;

type TabKey = typeof MATCH_TABS[number]['key'];

export default function LiveMatchPage() {
  const params = useParams();
  const matchId = String(params.id || 'demo');
  const { toast } = useToast();

  const [match, setMatch] = useState<MatchDetail | null>(null);
  const [balls, setBalls] = useState<BallData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<TabKey>('summary');
  const [inningsFilter, setInningsFilter] = useState<string>('ALL');
  const [overFilter, setOverFilter] = useState<string>('ALL');
  const [latestChat, setLatestChat] = useState<ChatMsg | null>(null);
  const [predRefresh, setPredRefresh] = useState(0);
  const [breakCountdown, setBreakCountdown] = useState<string | null>(null);

  useEffect(() => {
    if (!match?.breakType || match.breakType === 'NONE' || !match.nextResumeAt) {
      setBreakCountdown(null);
      return;
    }
    const update = () => {
      const diffMs = Math.max(0, new Date(match.nextResumeAt!).getTime() - Date.now());
      const mins = Math.floor(diffMs / 60000);
      const secs = Math.floor((diffMs % 60000) / 1000);
      setBreakCountdown(`${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`);
    };
    update();
    const t = setInterval(update, 1000);
    return () => clearInterval(t);
  }, [match?.breakType, match?.nextResumeAt]);

  const loadMatch = useCallback(async () => {
    try {
      const [detail, ballsRes] = await Promise.all([
        apiFetch<MatchDetail>(`/api/matches/${matchId}`),
        apiFetch<{ balls: BallData[] }>(`/api/matches/${matchId}/balls?since=0`),
      ]);
      setMatch(detail);
      setBalls([...ballsRes.balls].reverse());
      setError(null);
    } catch (err) {
      setError((err as Error).message || 'Failed to load match');
    } finally {
      setLoading(false);
    }
  }, [matchId]);

  useEffect(() => {
    void loadMatch();
  }, [loadMatch]);

  const { status: wsStatus } = useMatchSocket({
    matchId,
    initialSeq: match?.lastSeq ?? 0,
    enabled: Boolean(match),
    onBall: (ball) => {
      setBalls((prev) => (prev.some((b) => b.seq === ball.seq) ? prev : [ball, ...prev]));
      // Keep scorecard numbers snappy
      void apiFetch<MatchDetail>(`/api/matches/${matchId}`).then(setMatch).catch(() => {});
    },
    onCommentaryUpdate: (ballId, aiText) => {
      setBalls((prev) =>
        prev.map((b) => (b.id === ballId ? { ...b, commentary: aiText, aiCommentary: aiText } : b))
      );
    },
    onChat: (msg) => setLatestChat(msg),
    onNotification: (title, body, event) => {
      toast(title, body, event === 'WICKET' ? 'error' : 'info');
      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        new Notification(title, { body });
      }
    },
    onPredictionScored: (inn, ov, actualRuns, bucket) => {
      toast(`Over ${ov} Scored (Inn ${inn})`, `Actual: ${actualRuns} runs (bucket ${bucket})`, 'success');
      setPredRefresh((n) => n + 1);
    },
    onMatchReset: () => {
      toast('Demo match restarted', 'Starting a fresh simulated innings.', 'info');
      void loadMatch();
    },
  });

  const filteredBalls = useMemo(() => {
    return balls.filter((b) => {
      if (inningsFilter !== 'ALL' && String(b.inningsNumber) !== inningsFilter) return false;
      if (overFilter !== 'ALL' && String(b.over) !== overFilter) return false;
      return true;
    });
  }, [balls, inningsFilter, overFilter]);

  const availableOvers = useMemo(() => {
    const s = new Set<number>();
    balls.forEach((b) => {
      if (inningsFilter === 'ALL' || String(b.inningsNumber) === inningsFilter) s.add(b.over);
    });
    return Array.from(s).sort((a, b) => b - a);
  }, [balls, inningsFilter]);

  if (loading) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="h-44 rounded-2xl bg-slate-200 dark:bg-navy-800" />
        <div className="h-12 rounded-xl bg-slate-200 dark:bg-navy-800" />
        <div className="h-80 rounded-xl bg-slate-200 dark:bg-navy-800" />
      </div>
    );
  }

  if (error || !match) {
    return (
      <div className="card-surface p-8 text-center space-y-4">
        <h1 className="text-xl font-bold">Match unavailable</h1>
        <p className="text-sm text-slate-500">{error || 'Match not found.'}</p>
        <Link href="/" className="inline-flex items-center gap-2 text-sm text-cricket-600 font-semibold hover:underline">
          <ArrowLeft className="h-4 w-4" /> Back to Home
        </Link>
      </div>
    );
  }

  const activeInnings = match.activeInnings;
  const recentDots = balls.slice(0, 6).reverse();

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <Link
          href="/matches"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-cricket-600"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> All Matches
        </Link>

        <div className="flex items-center gap-2 text-[11px] font-semibold">
          {match.isSimulated && (
            <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300">
              Simulated Demo
            </span>
          )}
          <span
            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full ${
              wsStatus === 'connected'
                ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400'
                : 'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300'
            }`}
          >
            {wsStatus === 'connected' ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
            {wsStatus === 'connected' ? 'Live WS' : wsStatus}
          </span>
        </div>
      </div>

      {/* Live Scoreboard Header */}
      {match.breakType && match.breakType !== 'NONE' && breakCountdown && (
        <div className="rounded-xl border border-amber-400/50 bg-amber-50 dark:bg-amber-900/25 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-amber-900 dark:text-amber-200">
          <span>
            {match.breakType === 'INNINGS_BREAK'
              ? '⏳ 3-Minute Innings Break — Innings 2 starts soon'
              : '🏁 Match Complete — 10-Minute Break before next match'}
          </span>
          <span className="font-mono text-sm font-extrabold px-2.5 py-0.5 rounded bg-amber-500 text-navy-900">
            Resumes in {breakCountdown}
          </span>
        </div>
      )}

      <section className="rounded-2xl bg-gradient-to-br from-navy-900 via-navy-800 to-[#112a21] text-white p-5 sm:p-6 shadow-md border border-navy-700 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs text-slate-300">
              {match.status === 'LIVE' && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-600 text-white font-bold text-[10px]">
                  <Radio className="h-3 w-3 live-pulse" /> LIVE
                </span>
              )}
              <span>{match.series}</span>
              <span>•</span>
              <span>{match.format}</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight">{match.title}</h1>
            <p className="text-xs text-slate-300">{match.venue}</p>
          </div>

          {activeInnings && (
            <div className="text-right">
              <div className="text-xs text-slate-300 flex items-center justify-end gap-1.5">
                <span className="text-lg">{activeInnings.battingTeam.flagEmoji}</span>
                <span>{activeInnings.battingTeam.name} (Inn {activeInnings.inningsNumber})</span>
              </div>
              <div className="text-4xl font-extrabold tabular-nums tracking-tight">
                {activeInnings.totalRuns}/{activeInnings.wickets}
                <span className="text-lg font-medium text-slate-300 ml-2">
                  ({activeInnings.overs} ov)
                </span>
              </div>
              <div className="flex items-center justify-end gap-3 text-xs mt-1">
                <span className="text-cricket-400 font-semibold">CRR: {activeInnings.runRate}</span>
                {activeInnings.requiredRunRate !== null && (
                  <span className="text-amber-300 font-semibold">RRR: {activeInnings.requiredRunRate}</span>
                )}
                {match.target && (
                  <span className="text-blue-300 font-semibold">Target: {match.target}</span>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Situation + Recent balls strip */}
        <div className="pt-3 border-t border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-xs font-medium text-slate-200">{match.statusText}</p>
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] uppercase tracking-wide text-slate-400 mr-1">Recent:</span>
            {recentDots.map((b) => (
              <span
                key={b.id}
                title={b.commentary}
                className={`h-7 min-w-7 px-1.5 rounded-full text-[11px] font-bold flex items-center justify-center ${
                  b.isWicket
                    ? 'bg-red-600 text-white'
                    : b.runsOffBat === 6
                    ? 'bg-purple-600 text-white'
                    : b.runsOffBat === 4
                    ? 'bg-cricket-600 text-white'
                    : b.extraType !== 'NONE'
                    ? 'bg-amber-500 text-navy-900'
                    : 'bg-white/15 text-white'
                }`}
              >
                {b.isWicket ? 'W' : b.extraType === 'WIDE' ? 'WD' : b.extraType === 'NO_BALL' ? 'NB' : b.totalRuns}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* Tabs */}
      <div className="flex gap-1.5 overflow-x-auto pb-1 border-b border-slate-200 dark:border-navy-800">
        {MATCH_TABS.map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.key;
          return (
            <button
              key={t.key}
              onClick={() => setActiveTab(t.key)}
              className={`shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-bold rounded-t-lg border-b-2 transition ${
                active
                  ? 'border-cricket-600 text-cricket-600 dark:text-cricket-400 bg-cricket-50/60 dark:bg-cricket-600/10'
                  : 'border-transparent text-slate-500 hover:text-navy-900 dark:hover:text-white'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      {activeTab === 'summary' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 space-y-5">
            {activeInnings && (
              <div className="card-surface p-5 space-y-4">
                <h2 className="font-bold text-sm">At the Crease</h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-navy-800/70">
                    <div className="text-slate-400 text-[10px] uppercase">Striker *</div>
                    <div className="font-bold text-sm mt-0.5">{activeInnings.striker?.name ?? 'TBD'}</div>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-navy-800/70">
                    <div className="text-slate-400 text-[10px] uppercase">Non-Striker</div>
                    <div className="font-bold text-sm mt-0.5">{activeInnings.nonStriker?.name ?? 'TBD'}</div>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-navy-800/70">
                    <div className="text-slate-400 text-[10px] uppercase">Bowler</div>
                    <div className="font-bold text-sm mt-0.5">{activeInnings.currentBowler?.name ?? 'TBD'}</div>
                  </div>
                </div>
              </div>
            )}

            {/* Over-by-over Manhattan chart */}
            {activeInnings && activeInnings.overSummary.length > 0 && (
              <div className="card-surface p-5 space-y-3">
                <h2 className="font-bold text-sm">Runs Per Over (Innings {activeInnings.inningsNumber})</h2>
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={activeInnings.overSummary}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                      <XAxis dataKey="over" fontSize={11} />
                      <YAxis fontSize={11} />
                      <Tooltip />
                      <Bar dataKey="runs" fill="#16A34A" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            {/* Latest 6 deliveries */}
            <div className="card-surface p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-bold text-sm">Latest Commentary</h2>
                <button
                  onClick={() => setActiveTab('commentary')}
                  className="text-xs font-semibold text-accent-600 hover:underline"
                >
                  Full feed →
                </button>
              </div>
              {balls.length === 0 ? (
                <p className="text-xs text-slate-500">Waiting for first ball...</p>
              ) : (
                <div className="space-y-2">
                  {balls.slice(0, 6).map((b) => (
                    <BallRow key={b.id} ball={b} />
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="space-y-5">
            <AskMatchPanel matchId={matchId} />
          </div>
        </div>
      )}

      {activeTab === 'commentary' && (
        <div className="card-surface p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-bold text-base">Ball-by-Ball Commentary ({filteredBalls.length})</h2>
            <div className="flex items-center gap-2">
              <select
                value={inningsFilter}
                onChange={(e) => {
                  setInningsFilter(e.target.value);
                  setOverFilter('ALL');
                }}
                className="rounded-lg border border-slate-300 dark:border-navy-700 bg-transparent px-2.5 py-1.5 text-xs"
              >
                <option value="ALL">All Innings</option>
                {match.innings.map((i) => (
                  <option key={i.id} value={String(i.inningsNumber)}>
                    Innings {i.inningsNumber}
                  </option>
                ))}
              </select>
              <select
                value={overFilter}
                onChange={(e) => setOverFilter(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-navy-700 bg-transparent px-2.5 py-1.5 text-xs"
              >
                <option value="ALL">All Overs</option>
                {availableOvers.map((ov) => (
                  <option key={ov} value={String(ov)}>
                    Over {ov + 1} ({ov}.x)
                  </option>
                ))}
              </select>
            </div>
          </div>

          {filteredBalls.length === 0 ? (
            <p className="text-sm text-slate-500 py-8 text-center">No deliveries match this filter yet.</p>
          ) : (
            <div className="space-y-2.5 max-h-[640px] overflow-y-auto pr-1">
              {filteredBalls.map((b) => (
                <BallRow key={b.id} ball={b} />
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'scorecard' && (
        <div className="space-y-6">
          {match.innings.map((inn) => (
            <div key={inn.id} className="card-surface p-5 space-y-5 overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-navy-800">
                <h2 className="font-bold text-base flex items-center gap-2">
                  <span>{inn.battingTeam.flagEmoji}</span>
                  Innings {inn.inningsNumber}: {inn.battingTeam.name}
                </h2>
                <div className="font-extrabold text-lg tabular-nums">
                  {inn.totalRuns}/{inn.wickets}{' '}
                  <span className="text-xs font-normal text-slate-500">
                    ({inn.overs} ov • CRR {inn.runRate})
                  </span>
                </div>
              </div>

              {/* Batting table */}
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 dark:bg-navy-800/80 text-slate-500 uppercase text-[10px]">
                    <tr>
                      <th className="py-2.5 px-3">Batter</th>
                      <th className="py-2.5 px-3 text-right">R</th>
                      <th className="py-2.5 px-3 text-right">B</th>
                      <th className="py-2.5 px-3 text-right">4s</th>
                      <th className="py-2.5 px-3 text-right">6s</th>
                      <th className="py-2.5 px-3 text-right">SR</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-navy-800">
                    {inn.battingScorecard.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-4 text-center text-slate-400">
                          No batting entries yet.
                        </td>
                      </tr>
                    ) : (
                      inn.battingScorecard.map((row) => (
                        <tr key={row.playerId}>
                          <td className="py-2.5 px-3">
                            <div className="font-semibold">
                              {row.name}
                              {!row.isOut && <span className="text-cricket-600 ml-1">*</span>}
                            </div>
                            <div className="text-[10px] text-slate-400">{row.dismissalText}</div>
                          </td>
                          <td className="py-2.5 px-3 text-right font-bold tabular-nums">{row.runs}</td>
                          <td className="py-2.5 px-3 text-right tabular-nums">{row.balls}</td>
                          <td className="py-2.5 px-3 text-right tabular-nums">{row.fours}</td>
                          <td className="py-2.5 px-3 text-right tabular-nums">{row.sixes}</td>
                          <td className="py-2.5 px-3 text-right tabular-nums">{row.strikeRate}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              <div className="text-xs text-slate-500">
                <strong>Extras:</strong> {inn.extras.total} (wd {inn.extras.wides}, nb {inn.extras.noBalls}, b {inn.extras.byes}, lb {inn.extras.legByes})
              </div>

              {/* Bowling table */}
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 dark:bg-navy-800/80 text-slate-500 uppercase text-[10px]">
                    <tr>
                      <th className="py-2.5 px-3">Bowler</th>
                      <th className="py-2.5 px-3 text-right">O</th>
                      <th className="py-2.5 px-3 text-right">M</th>
                      <th className="py-2.5 px-3 text-right">R</th>
                      <th className="py-2.5 px-3 text-right">W</th>
                      <th className="py-2.5 px-3 text-right">Econ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-navy-800">
                    {inn.bowlingScorecard.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-4 text-center text-slate-400">
                          No bowling entries yet.
                        </td>
                      </tr>
                    ) : (
                      inn.bowlingScorecard.map((row) => (
                        <tr key={row.playerId}>
                          <td className="py-2.5 px-3 font-semibold">{row.name}</td>
                          <td className="py-2.5 px-3 text-right tabular-nums">{row.overs}</td>
                          <td className="py-2.5 px-3 text-right tabular-nums">{row.maidens}</td>
                          <td className="py-2.5 px-3 text-right tabular-nums">{row.runs}</td>
                          <td className="py-2.5 px-3 text-right font-bold tabular-nums">{row.wickets}</td>
                          <td className="py-2.5 px-3 text-right tabular-nums">{row.economy}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      )}

      {activeTab === 'squads' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {[
            { team: match.teamA, players: match.playingXI.teamA },
            { team: match.teamB, players: match.playingXI.teamB },
          ].map(({ team, players }) => (
            <div key={team.id} className="card-surface p-5 space-y-3">
              <h2 className="font-bold text-base flex items-center gap-2">
                <span className="text-xl">{team.flagEmoji}</span> {team.name} Playing XI
              </h2>
              {players.length === 0 ? (
                <p className="text-xs text-slate-500">Playing XI not announced yet.</p>
              ) : (
                <ul className="divide-y divide-slate-100 dark:divide-navy-800">
                  {players.map((p) => (
                    <li key={p.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold">{p.name}</span>
                          {p.isCaptain && (
                            <span className="px-1.5 py-0.5 rounded bg-accent-600 text-white text-[9px] font-bold">
                              C • Captain
                            </span>
                          )}
                          {p.isViceCaptain && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-500 text-navy-900 text-[9px] font-bold">
                              VC • Vice-Captain
                            </span>
                          )}
                          {p.isWicketKeeper && (
                            <span className="px-1.5 py-0.5 rounded bg-cricket-600 text-white text-[9px] font-bold">
                              WK
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-slate-400 mt-0.5">
                          {p.battingStyle} • {p.bowlingStyle}
                        </div>
                      </div>
                      <span className="shrink-0 text-[10px] px-2 py-0.5 rounded bg-slate-100 dark:bg-navy-800 font-semibold">
                        {p.role === 'BATTER'
                          ? 'Batter'
                          : p.role === 'BOWLER'
                          ? 'Bowler'
                          : p.role === 'ALL_ROUNDER'
                          ? 'All-Rounder'
                          : 'Wicket-Keeper'}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      )}

      {activeTab === 'predictions' && (
        <PredictionsPanel matchId={matchId} refreshSignal={predRefresh} />
      )}

      {activeTab === 'chat' && (
        <FanChatPanel matchId={matchId} incomingMessage={latestChat} />
      )}

      {activeTab === 'ai' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <AskMatchPanel matchId={matchId} />
          <div className="card-surface p-5 space-y-4">
            <h3 className="font-bold text-base flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-cricket-600" />
              AI Innings Summaries
            </h3>
            {match.innings.map((inn) => (
              <div key={inn.id} className="p-4 rounded-xl bg-slate-50 dark:bg-navy-800/60 space-y-2 text-xs">
                <div className="font-bold">
                  Innings {inn.inningsNumber} — {inn.battingTeam.name} ({inn.totalRuns}/{inn.wickets} in {inn.overs} ov)
                </div>
                {inn.aiSummary ? (
                  <>
                    <p className="text-slate-600 dark:text-slate-300">{inn.aiSummary}</p>
                    {inn.highlights.length > 0 && (
                      <ul className="list-disc pl-4 space-y-1 text-slate-500 dark:text-slate-400">
                        {inn.highlights.map((h, i) => (
                          <li key={i}>{h}</li>
                        ))}
                      </ul>
                    )}
                    {inn.topBatterSummary && (
                      <p>
                        <strong>Top Batter:</strong> {inn.topBatterSummary}
                      </p>
                    )}
                    {inn.topBowlerSummary && (
                      <p>
                        <strong>Top Bowler:</strong> {inn.topBowlerSummary}
                      </p>
                    )}
                  </>
                ) : (
                  <p className="text-slate-400">
                    AI summary will automatically generate when Innings {inn.inningsNumber} concludes.
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function BallRow({ ball }: { ball: BallData }) {
  return (
    <div className="flex items-start gap-3 p-3 rounded-lg border border-slate-100 dark:border-navy-800 bg-slate-50/60 dark:bg-navy-800/40">
      <div className="shrink-0 text-center w-12">
        <div className="text-xs font-extrabold tabular-nums">{ball.label}</div>
        <span
          className={`mt-1 inline-flex items-center justify-center h-6 min-w-6 px-1.5 rounded-full text-[11px] font-bold ${
            ball.isWicket
              ? 'bg-red-600 text-white'
              : ball.runsOffBat === 6
              ? 'bg-purple-600 text-white'
              : ball.runsOffBat === 4
              ? 'bg-cricket-600 text-white'
              : ball.extraType !== 'NONE'
              ? 'bg-amber-500 text-navy-900'
              : 'bg-slate-200 dark:bg-navy-700 text-slate-800 dark:text-slate-100'
          }`}
        >
          {ball.isWicket ? 'W' : ball.extraType === 'WIDE' ? 'WD' : ball.extraType === 'NO_BALL' ? 'NB' : ball.totalRuns}
        </span>
      </div>
      <div className="flex-1 min-w-0 space-y-0.5">
        <p className="text-xs sm:text-sm leading-relaxed">{ball.commentary}</p>
        <div className="text-[10px] text-slate-400 flex flex-wrap gap-2">
          <span>{ball.bowler} to {ball.batter}</span>
          <span>• seq #{ball.seq}</span>
          {ball.aiCommentary && (
            <span className="text-cricket-600 dark:text-cricket-400 font-semibold">AI Enhanced</span>
          )}
        </div>
      </div>
    </div>
  );
}
