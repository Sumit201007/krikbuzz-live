'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Bot,
  Flame,
  Newspaper,
  Radio,
  Sparkles,
  Trophy,
  TrendingUp,
} from 'lucide-react';
import { apiFetch } from '@/services/api';
import { MatchCard } from '@/components/MatchCard';
import type { LeaderboardEntry, MatchSummary, NewsArticle } from '@/types';

interface TopPerformers {
  topBatters: Array<{ name: string; team: string; runs: number; balls: number }>;
  topBowlers: Array<{ name: string; team: string; wickets: number; runs: number; legalBalls: number }>;
}

export default function HomePage() {
  const [matches, setMatches] = useState<MatchSummary[]>([]);
  const [news, setNews] = useState<NewsArticle[]>([]);
  const [leaders, setLeaders] = useState<LeaderboardEntry[]>([]);
  const [performers, setPerformers] = useState<TopPerformers>({ topBatters: [], topBowlers: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const load = async () => {
      try {
        const [mRes, nRes, lRes, pRes] = await Promise.all([
          apiFetch<{ matches: MatchSummary[] }>('/api/matches'),
          apiFetch<{ articles: NewsArticle[] }>('/api/news'),
          apiFetch<{ leaderboard: LeaderboardEntry[] }>('/api/leaderboard?period=OVERALL'),
          apiFetch<TopPerformers>('/api/stats/top-performers'),
        ]);
        setMatches(mRes.matches);
        setNews(nRes.articles);
        setLeaders(lRes.leaderboard.slice(0, 5));
        setPerformers(pRes);
      } catch (err) {
        setError((err as Error).message || 'Could not reach the Krikbuzz Live API.');
      } finally {
        setLoading(false);
      }
    };
    void load();
    const timer = setInterval(() => void load(), 10000);
    return () => clearInterval(timer);
  }, []);

  const liveMatches = matches.filter((m) => m.status === 'LIVE');
  const upcomingMatches = matches.filter((m) => m.status === 'UPCOMING');
  const completedMatches = matches.filter((m) => m.status === 'COMPLETED');
  const featured = liveMatches.find((m) => m.id === 'demo') ?? liveMatches[0] ?? matches[0];

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-64 rounded-2xl bg-slate-200 dark:bg-navy-800" />
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-44 rounded-xl bg-slate-200 dark:bg-navy-800" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {error && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-900/20 dark:border-amber-700 p-4 text-sm text-amber-800 dark:text-amber-200">
          {error} — Ensure the backend server is running on <code className="font-mono">http://localhost:4000</code>.
        </div>
      )}

      {/* Hero Featured Live Match */}
      <section className="rounded-2xl bg-gradient-to-br from-navy-900 via-navy-800 to-[#0f2b22] text-white p-6 sm:p-8 shadow-lg border border-navy-700/80 relative overflow-hidden">
        <div className="absolute -right-24 -top-24 h-72 w-72 rounded-full bg-cricket-600/20 blur-3xl pointer-events-none" />
        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-7 space-y-4">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-xs font-semibold">
              <Sparkles className="h-3.5 w-3.5 text-cricket-400" />
              Krikbuzz Live • AI Powered Cricket Match Centre
            </div>
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight leading-tight">
              Every Ball. Every Moment.{' '}
              <span className="text-cricket-500">Powered by AI.</span>
            </h1>
            <p className="text-slate-300 text-sm sm:text-base max-w-xl">
              Follow real-time ball-by-ball action, lock over-run predictions, chat with fans under AI moderation, and interrogate live statistics with Ask the Match.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                href={featured ? `/matches/${featured.id}` : '/matches/demo'}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-cricket-600 hover:bg-cricket-700 text-white text-sm font-bold shadow transition"
              >
                <Radio className="h-4 w-4 live-pulse" />
                View Live Match
              </Link>
              <Link
                href="/assistant"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-sm font-semibold border border-white/15 transition"
              >
                <Bot className="h-4 w-4" />
                Ask the Match AI
              </Link>
            </div>
          </div>

          {featured && (
            <div className="lg:col-span-5">
              <div className="rounded-xl bg-white/10 backdrop-blur border border-white/15 p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-red-300">
                    <span className="h-2 w-2 rounded-full bg-red-500 live-pulse" />
                    {featured.status} {featured.isSimulated ? '• SIMULATED DEMO' : ''}
                  </span>
                  <span className="text-xs text-slate-300">{featured.format} • {featured.totalOvers} ov</span>
                </div>

                <div className="flex items-center justify-between text-xl font-bold">
                  <div className="flex items-center gap-2">
                    <span className="text-2xl">{featured.teamA.flagEmoji}</span>
                    <span>{featured.teamA.shortName}</span>
                  </div>
                  <span className="text-xs font-semibold text-slate-400">VS</span>
                  <div className="flex items-center gap-2">
                    <span>{featured.teamB.shortName}</span>
                    <span className="text-2xl">{featured.teamB.flagEmoji}</span>
                  </div>
                </div>

                {featured.liveScore ? (
                  <div className="bg-navy-950/60 rounded-lg p-3.5 flex items-end justify-between">
                    <div>
                      <div className="text-xs text-slate-400">{featured.liveScore.battingTeamName} Batting</div>
                      <div className="text-3xl font-extrabold tabular-nums">
                        {featured.liveScore.totalRuns}/{featured.liveScore.wickets}
                      </div>
                    </div>
                    <div className="text-right text-xs space-y-0.5">
                      <div className="text-slate-200 font-semibold">Overs: {featured.liveScore.overs}</div>
                      <div className="text-cricket-400 font-semibold">CRR: {featured.liveScore.runRate}</div>
                    </div>
                  </div>
                ) : (
                  <div className="bg-navy-950/60 rounded-lg p-3 text-xs text-slate-300">
                    {featured.statusText}
                  </div>
                )}

                <div className="flex items-center justify-between text-xs text-slate-300">
                  <span className="truncate">{featured.venue}</span>
                  <Link href={`/matches/${featured.id}`} className="text-cricket-400 font-semibold hover:underline shrink-0">
                    Open Match Centre →
                  </Link>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Live Matches */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold flex items-center gap-2">
            <Flame className="h-5 w-5 text-red-500" />
            Live Matches
          </h2>
          <Link href="/matches?tab=LIVE" className="text-xs font-semibold text-accent-600 hover:underline flex items-center gap-1">
            View all <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
        {liveMatches.length === 0 ? (
          <div className="card-surface p-6 text-sm text-slate-500">No live matches right now.</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {liveMatches.map((m) => (
              <MatchCard key={m.id} match={m} />
            ))}
          </div>
        )}
      </section>

      {/* Mid Grid: Upcoming & Results + Right Sidebar Widgets */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 space-y-6">
          <section className="space-y-3">
            <h2 className="text-lg font-bold">Upcoming Fixtures</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {upcomingMatches.map((m) => (
                <MatchCard key={m.id} match={m} />
              ))}
            </div>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold">Recently Completed</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {completedMatches.map((m) => (
                <MatchCard key={m.id} match={m} />
              ))}
            </div>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold flex items-center gap-2">
              <Newspaper className="h-5 w-5 text-accent-600" />
              Latest Cricket News & AI Insights
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {news.map((article) => (
                <article key={article.id} className="card-surface p-4 space-y-2">
                  <span className="inline-block text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded bg-cricket-100 text-cricket-700 dark:bg-cricket-700/30 dark:text-cricket-400">
                    {article.category}
                  </span>
                  <h3 className="font-bold text-sm leading-snug">{article.title}</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">{article.summary}</p>
                  <p className="text-[11px] text-slate-400">By {article.author}</p>
                </article>
              ))}
            </div>
          </section>
        </div>

        {/* Right Column: Top Performers & Leaderboard */}
        <div className="space-y-6">
          <section className="card-surface p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-base flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-cricket-600" />
                Top Performers (Demo)
              </h2>
            </div>

            <div className="space-y-2">
              <div className="text-[11px] font-bold uppercase text-slate-400">Leading Batters</div>
              {performers.topBatters.length === 0 ? (
                <p className="text-xs text-slate-500">Waiting for deliveries...</p>
              ) : (
                performers.topBatters.slice(0, 4).map((b) => (
                  <div key={b.name} className="flex items-center justify-between text-xs py-1.5 border-b border-slate-100 dark:border-navy-800 last:border-0">
                    <div>
                      <span className="font-semibold">{b.name}</span>{' '}
                      <span className="text-slate-400">({b.team})</span>
                    </div>
                    <span className="font-bold tabular-nums">
                      {b.runs} <span className="text-slate-400 font-normal">({b.balls})</span>
                    </span>
                  </div>
                ))
              )}
            </div>

            <div className="space-y-2 pt-1">
              <div className="text-[11px] font-bold uppercase text-slate-400">Leading Bowlers</div>
              {performers.topBowlers.length === 0 ? (
                <p className="text-xs text-slate-500">Waiting for wickets...</p>
              ) : (
                performers.topBowlers.slice(0, 4).map((b) => (
                  <div key={b.name} className="flex items-center justify-between text-xs py-1.5 border-b border-slate-100 dark:border-navy-800 last:border-0">
                    <div>
                      <span className="font-semibold">{b.name}</span>{' '}
                      <span className="text-slate-400">({b.team})</span>
                    </div>
                    <span className="font-bold tabular-nums">
                      {b.wickets}/{b.runs}
                    </span>
                  </div>
                ))
              )}
            </div>
          </section>

          <section className="card-surface p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-base flex items-center gap-2">
                <Trophy className="h-4 w-4 text-amber-500" />
                Top Predictors
              </h2>
              <Link href="/leaderboard" className="text-xs font-semibold text-accent-600 hover:underline">
                Full board
              </Link>
            </div>
            <div className="space-y-2">
              {leaders.map((row) => (
                <div
                  key={row.userId}
                  className="flex items-center justify-between text-xs p-2 rounded-lg bg-slate-50 dark:bg-navy-800/70"
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`h-6 w-6 rounded-full flex items-center justify-center font-bold text-[11px] ${
                        row.rank === 1
                          ? 'bg-amber-400 text-navy-900'
                          : row.rank === 2
                          ? 'bg-slate-300 text-navy-900'
                          : row.rank === 3
                          ? 'bg-amber-700 text-white'
                          : 'bg-slate-200 dark:bg-navy-700 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {row.rank}
                    </span>
                    <div>
                      <div className="font-semibold">{row.username}</div>
                      <div className="text-[10px] text-slate-400">{row.accuracy}% accuracy</div>
                    </div>
                  </div>
                  <div className="font-bold text-cricket-600 dark:text-cricket-400 tabular-nums">
                    {row.totalPoints} pts
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
