import Link from 'next/link';
import { ArrowRight, MapPin } from 'lucide-react';
import type { MatchSummary } from '@/types';
import { formatDate } from '@/lib/utils';

export function MatchCard({ match }: { match: MatchSummary }) {
  const isLive = match.status === 'LIVE';
  const isDone = match.status === 'COMPLETED';

  return (
    <Link
      href={`/matches/${match.id}`}
      className="card-surface p-4 hover:border-cricket-500/70 hover:shadow-md transition flex flex-col gap-3 group"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
          {match.series} • {match.format}
        </span>
        <div className="flex items-center gap-1.5 shrink-0">
          {match.isSimulated && (
            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300">
              SIM
            </span>
          )}
          {isLive ? (
            <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300">
              <span className="h-1.5 w-1.5 rounded-full bg-red-500 live-pulse" />
              LIVE
            </span>
          ) : isDone ? (
            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
              RESULT
            </span>
          ) : (
            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
              UPCOMING
            </span>
          )}
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 font-semibold text-sm">
            <span className="text-lg">{match.teamA.flagEmoji}</span>
            <span>{match.teamA.name}</span>
          </div>
          {match.liveScore && match.liveScore.battingTeam === match.teamA.shortName && (
            <span className="font-bold text-sm tabular-nums">
              {match.liveScore.totalRuns}/{match.liveScore.wickets}{' '}
              <span className="text-xs font-normal text-slate-500">({match.liveScore.overs})</span>
            </span>
          )}
        </div>

        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 font-semibold text-sm">
            <span className="text-lg">{match.teamB.flagEmoji}</span>
            <span>{match.teamB.name}</span>
          </div>
          {match.liveScore && match.liveScore.battingTeam === match.teamB.shortName && (
            <span className="font-bold text-sm tabular-nums">
              {match.liveScore.totalRuns}/{match.liveScore.wickets}{' '}
              <span className="text-xs font-normal text-slate-500">({match.liveScore.overs})</span>
            </span>
          )}
        </div>
      </div>

      <div className="pt-2 border-t border-slate-100 dark:border-navy-800 flex items-center justify-between gap-2 text-xs">
        <div className="text-slate-600 dark:text-slate-300 truncate font-medium">
          {match.status === 'UPCOMING'
            ? formatDate(match.startTime)
            : match.statusText || `${match.teamA.shortName} vs ${match.teamB.shortName}`}
        </div>
        <span className="inline-flex items-center gap-1 text-cricket-600 dark:text-cricket-400 font-semibold shrink-0 group-hover:translate-x-0.5 transition">
          {isLive ? 'Live Centre' : 'Details'}
          <ArrowRight className="h-3.5 w-3.5" />
        </span>
      </div>

      <div className="flex items-center gap-1 text-[11px] text-slate-400 truncate">
        <MapPin className="h-3 w-3 shrink-0" />
        {match.venue}
      </div>
    </Link>
  );
}
