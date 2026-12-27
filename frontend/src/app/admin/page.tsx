'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ShieldCheck,
  Play,
  Square,
  RotateCcw,
  StepForward,
  Users,
  Activity,
  Trash2,
  Plus,
} from 'lucide-react';
import { apiFetch, ApiError } from '@/services/api';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/useToast';

interface AdminOverview {
  metrics: {
    totalUsers: number;
    activeUsers: number;
    totalMatches: number;
    liveMatches: number;
    totalBalls: number;
    totalPredictions: number;
    totalMessages: number;
    blockedMessages: number;
  };
  redisConnected: boolean;
  ai: { primaryProvider: string; configuredProviders: string[]; fallbackActive: boolean };
  recentLogs: Array<{ id: string; action: string; entity: string; entityId: string | null; createdAt: string; user?: { name: string } | null }>;
}

interface SimEntry {
  id: string;
  title: string;
  status: string;
  activeInProcess: boolean;
}

interface TeamRow {
  id: string;
  name: string;
  shortName: string;
}

export default function AdminDashboardPage() {
  const { user, loading: authLoading } = useAuth();
  const { toast } = useToast();
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [sims, setSims] = useState<SimEntry[]>([]);
  const [teams, setTeams] = useState<TeamRow[]>([]);
  const [chatLogs, setChatLogs] = useState<Array<{ id: string; text: string; isModerated: boolean; user: { name: string }; match: { id: string } }>>([]);
  const [newMatchTitle, setNewMatchTitle] = useState('');
  const [newMatchVenue, setNewMatchVenue] = useState('');
  const [teamAId, setTeamAId] = useState('');
  const [teamBId, setTeamBId] = useState('');

  const load = useCallback(async () => {
    try {
      const [ov, simRes, teamRes, chatRes] = await Promise.all([
        apiFetch<AdminOverview>('/api/admin/overview'),
        apiFetch<{ simulators: SimEntry[] }>('/api/admin/simulators'),
        apiFetch<{ teams: TeamRow[] }>('/api/admin/teams'),
        apiFetch<{ messages: typeof chatLogs }>('/api/admin/chat'),
      ]);
      setOverview(ov);
      setSims(simRes.simulators);
      setTeams(teamRes.teams);
      setChatLogs(chatRes.messages.slice(0, 20));
      if (teamRes.teams.length >= 2) {
        setTeamAId((prev) => prev || teamRes.teams[0].id);
        setTeamBId((prev) => prev || teamRes.teams[1].id);
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 403) {
        toast('Access denied', 'Admin role required.', 'error');
      }
    }
  }, [toast]);

  useEffect(() => {
    if (user?.role === 'ADMIN') void load();
  }, [user, load]);

  const controlSim = async (matchId: string, action: 'start' | 'stop' | 'restart' | 'tick') => {
    try {
      await apiFetch(`/api/matches/${matchId}/simulate`, {
        method: 'POST',
        body: JSON.stringify({ action }),
      });
      toast('Simulator updated', `${action.toUpperCase()} executed for "${matchId}"`, 'success');
      void load();
    } catch (err) {
      toast('Simulator error', (err as Error).message, 'error');
    }
  };

  const createMatch = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/matches', {
        method: 'POST',
        body: JSON.stringify({
          title: newMatchTitle,
          venue: newMatchVenue,
          teamAId,
          teamBId,
          format: 'T20',
          totalOvers: 20,
          status: 'UPCOMING',
          isSimulated: true,
        }),
      });
      setNewMatchTitle('');
      setNewMatchVenue('');
      toast('Match created', 'Fixture added to database.', 'success');
      void load();
    } catch (err) {
      toast('Could not create match', (err as Error).message, 'error');
    }
  };

  const moderateMsg = async (id: string) => {
    try {
      await apiFetch(`/api/admin/chat/${id}`, { method: 'DELETE' });
      toast('Message hidden', 'Flagged as moderated.', 'info');
      void load();
    } catch (err) {
      toast('Error', (err as Error).message, 'error');
    }
  };

  if (authLoading) return <div className="h-40 rounded-xl bg-slate-200 dark:bg-navy-800 animate-pulse" />;

  if (!user || user.role !== 'ADMIN') {
    return (
      <div className="max-w-md mx-auto card-surface p-8 text-center space-y-4">
        <ShieldCheck className="h-10 w-10 mx-auto text-red-500" />
        <h1 className="text-xl font-bold">Admin Access Required</h1>
        <p className="text-xs text-slate-500">
          Only users with the <strong>ADMIN</strong> role can access simulator controls and platform management.
        </p>
        <Link href="/auth" className="inline-flex px-5 py-2.5 rounded-lg bg-accent-600 text-white text-sm font-bold">
          Sign In as Admin
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <ShieldCheck className="h-6 w-6 text-accent-600" />
            Admin Dashboard
          </h1>
          <p className="text-sm text-slate-500">
            Monitor live traffic, control ball simulators, manage fixtures, and moderate fan chat.
          </p>
        </div>
        <div className="flex gap-2 text-[11px] font-semibold">
          <span className="px-2.5 py-1 rounded-full bg-slate-100 dark:bg-navy-800">
            Redis: {overview?.redisConnected ? 'Connected' : 'In-Memory Fallback'}
          </span>
          <span className="px-2.5 py-1 rounded-full bg-slate-100 dark:bg-navy-800">
            AI: {overview?.ai.fallbackActive ? 'Deterministic Fallback' : overview?.ai.primaryProvider}
          </span>
        </div>
      </div>

      {/* Metrics */}
      {overview && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[
            { label: 'Total Users', value: overview.metrics.totalUsers },
            { label: 'Live Matches', value: overview.metrics.liveMatches },
            { label: 'Balls Delivered', value: overview.metrics.totalBalls },
            { label: 'Predictions', value: overview.metrics.totalPredictions },
            { label: 'Total Matches', value: overview.metrics.totalMatches },
            { label: 'Active WS Clients', value: overview.metrics.activeUsers },
            { label: 'Chat Messages', value: overview.metrics.totalMessages },
            { label: 'Blocked Messages', value: overview.metrics.blockedMessages },
          ].map((m) => (
            <div key={m.label} className="card-surface p-4 space-y-1">
              <div className="text-[11px] font-semibold uppercase text-slate-400">{m.label}</div>
              <div className="text-2xl font-extrabold tabular-nums">{m.value}</div>
            </div>
          ))}
        </div>
      )}

      {/* Simulator Controls */}
      <section className="card-surface p-5 space-y-4">
        <h2 className="font-bold text-base flex items-center gap-2">
          <Activity className="h-4 w-4 text-cricket-600" />
          Ball Engine Simulator Controls
        </h2>
        <div className="space-y-3">
          {sims.map((s) => (
            <div key={s.id} className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-lg bg-slate-50 dark:bg-navy-800/60">
              <div>
                <div className="font-bold text-sm">
                  {s.title} <code className="text-xs font-mono text-slate-400">({s.id})</code>
                </div>
                <div className="text-xs text-slate-500">
                  Engine:{' '}
                  <span className={s.activeInProcess ? 'text-cricket-600 font-bold' : 'text-amber-600 font-semibold'}>
                    {s.activeInProcess ? 'Running' : 'Stopped'}
                  </span>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => void controlSim(s.id, 'start')}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-cricket-600 hover:bg-cricket-700 text-white text-xs font-bold"
                >
                  <Play className="h-3.5 w-3.5" /> Start
                </button>
                <button
                  onClick={() => void controlSim(s.id, 'stop')}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-navy-900 text-xs font-bold"
                >
                  <Square className="h-3.5 w-3.5" /> Stop
                </button>
                <button
                  onClick={() => void controlSim(s.id, 'tick')}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-accent-600 hover:bg-accent-700 text-white text-xs font-bold"
                >
                  <StepForward className="h-3.5 w-3.5" /> 1 Ball
                </button>
                <button
                  onClick={() => void controlSim(s.id, 'restart')}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Reset
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Create Match */}
        <section className="card-surface p-5 space-y-4">
          <h2 className="font-bold text-base flex items-center gap-2">
            <Plus className="h-4 w-4 text-accent-600" />
            Create Fixture
          </h2>
          <form onSubmit={createMatch} className="space-y-3 text-xs">
            <input
              required
              value={newMatchTitle}
              onChange={(e) => setNewMatchTitle(e.target.value)}
              placeholder="Match title (e.g. India vs Australia - Final)"
              className="w-full rounded-lg border border-slate-300 dark:border-navy-700 bg-transparent px-3 py-2"
            />
            <input
              required
              value={newMatchVenue}
              onChange={(e) => setNewMatchVenue(e.target.value)}
              placeholder="Venue (e.g. Eden Gardens, Kolkata)"
              className="w-full rounded-lg border border-slate-300 dark:border-navy-700 bg-transparent px-3 py-2"
            />
            <div className="grid grid-cols-2 gap-3">
              <select
                value={teamAId}
                onChange={(e) => setTeamAId(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-navy-700 bg-transparent px-3 py-2"
              >
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
              <select
                value={teamBId}
                onChange={(e) => setTeamBId(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-navy-700 bg-transparent px-3 py-2"
              >
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
            </div>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-cricket-600 hover:bg-cricket-700 text-white font-bold"
            >
              Create Match
            </button>
          </form>
        </section>

        {/* Chat Moderation */}
        <section className="card-surface p-5 space-y-3">
          <h2 className="font-bold text-base flex items-center gap-2">
            <Users className="h-4 w-4 text-cricket-600" />
            Recent Fan Chat Moderation
          </h2>
          <div className="space-y-2 max-h-64 overflow-y-auto">
            {chatLogs.map((msg) => (
              <div key={msg.id} className="flex items-start justify-between gap-2 p-2.5 rounded-lg bg-slate-50 dark:bg-navy-800/50 text-xs">
                <div className="min-w-0">
                  <span className="font-bold">{msg.user.name}</span>{' '}
                  <span className="text-slate-400">({msg.match.id})</span>
                  <p className={msg.isModerated ? 'line-through text-slate-400' : ''}>{msg.text}</p>
                </div>
                {!msg.isModerated && (
                  <button
                    onClick={() => void moderateMsg(msg.id)}
                    title="Hide message"
                    className="p-1.5 rounded text-red-500 hover:bg-red-50 dark:hover:bg-red-900/30"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
