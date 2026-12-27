import { prisma } from '../../config/prisma.js';
import {
  calculateRequiredRunRate,
  calculateRunRate,
  computeBattingScorecard,
  computeBowlingScorecard,
  formatOvers,
} from '../../utils/cricket.js';
import { serializeBall } from '../../websocket/hub.js';
import type { GroundedMatchContext } from '../ai/ai.service.js';

export async function getMatchSummaryList(filter?: {
  status?: 'UPCOMING' | 'LIVE' | 'COMPLETED';
  category?: 'IPL' | 'INTERNATIONAL';
  format?: 'T20' | 'ODI' | 'TEST';
}) {
  const matches = await prisma.match.findMany({
    where: {
      ...(filter?.status ? { status: filter.status } : {}),
      ...(filter?.category ? { category: filter.category } : {}),
      ...(filter?.format ? { format: filter.format } : {}),
    },
    orderBy: [
      { status: 'asc' },
      { startTime: 'desc' },
    ],
    include: {
      teamA: true,
      teamB: true,
      winnerTeam: true,
      innings: {
        orderBy: { inningsNumber: 'asc' },
        include: {
          battingTeam: true,
          bowlingTeam: true,
        },
      },
    },
  });

  return matches.map((m) => {
    const activeInnings =
      m.innings.find((i) => i.inningsNumber === m.currentInnings) ??
      m.innings[m.innings.length - 1] ??
      null;

    const inningsSummaries = m.innings.map((inn) => ({
      inningsNumber: inn.inningsNumber,
      battingTeamId: inn.battingTeamId,
      battingTeam: inn.battingTeam.name,
      battingShortName: inn.battingTeam.shortName,
      bowlingTeam: inn.bowlingTeam.name,
      totalRuns: inn.totalRuns,
      wickets: inn.wickets,
      legalBalls: inn.legalBalls,
      overs: formatOvers(inn.legalBalls),
      runRate: calculateRunRate(inn.totalRuns, inn.legalBalls),
      isCompleted: inn.isCompleted,
    }));

    return {
      id: m.id,
      title: m.title,
      series: m.series,
      venue: m.venue,
      format: m.format,
      category: m.category,
      status: m.status,
      totalOvers: m.totalOvers,
      isSimulated: m.isSimulated,
      simulatorRunning: m.simulatorRunning,
      breakType: m.breakType,
      nextResumeAt: m.nextResumeAt,
      currentInnings: m.currentInnings,
      target: m.target,
      statusText: m.statusText,
      startTime: m.startTime,
      endedAt: m.endedAt,
      teamA: m.teamA,
      teamB: m.teamB,
      winnerTeam: m.winnerTeam,
      innings: inningsSummaries,
      liveScore: activeInnings
        ? {
            battingTeam: activeInnings.battingTeam.shortName,
            battingTeamName: activeInnings.battingTeam.name,
            totalRuns: activeInnings.totalRuns,
            wickets: activeInnings.wickets,
            overs: formatOvers(activeInnings.legalBalls),
            runRate: calculateRunRate(activeInnings.totalRuns, activeInnings.legalBalls),
            requiredRunRate: calculateRequiredRunRate(
              m.target,
              activeInnings.totalRuns,
              activeInnings.legalBalls,
              m.totalOvers
            ),
          }
        : null,
    };
  });
}

export async function getFullMatchDetail(matchId: string) {
  const match = await prisma.match.findUnique({
    where: { id: matchId },
    include: {
      teamA: true,
      teamB: true,
      tossWinner: true,
      winnerTeam: true,
      matchPlayers: {
        orderBy: [{ teamId: 'asc' }, { battingOrder: 'asc' }],
        include: { player: true, team: true },
      },
      innings: {
        orderBy: { inningsNumber: 'asc' },
        include: {
          battingTeam: true,
          bowlingTeam: true,
          striker: true,
          nonStriker: true,
          bowler: true,
        },
      },
      balls: {
        orderBy: { seq: 'asc' },
        include: {
          batter: { select: { id: true, name: true } },
          bowler: { select: { id: true, name: true } },
          dismissedPlayer: { select: { id: true, name: true } },
        },
      },
    },
  });

  if (!match) return null;

  const inningsDetails = match.innings.map((inn) => {
    const innBalls = match.balls.filter((b) => b.inningsNumber === inn.inningsNumber);
    const batting = computeBattingScorecard(innBalls);
    const bowling = computeBowlingScorecard(innBalls);
    const runRate = calculateRunRate(inn.totalRuns, inn.legalBalls);
    const reqRunRate = calculateRequiredRunRate(
      inn.target ?? (inn.inningsNumber === 2 ? match.target : null),
      inn.totalRuns,
      inn.legalBalls,
      match.totalOvers
    );

    // Over-by-over run totals for charts
    const overMap = new Map<number, { over: number; runs: number; wickets: number; legalBalls: number }>();
    for (const b of innBalls) {
      const oNum = b.over + 1;
      const entry = overMap.get(oNum) ?? { over: oNum, runs: 0, wickets: 0, legalBalls: 0 };
      entry.runs += b.totalRuns;
      if (b.isWicket) entry.wickets += 1;
      if (b.isLegal) entry.legalBalls += 1;
      overMap.set(oNum, entry);
    }

    let cumulative = 0;
    const worm = Array.from(overMap.values())
      .sort((a, b) => a.over - b.over)
      .map((o) => {
        cumulative += o.runs;
        return { ...o, cumulativeRuns: cumulative };
      });

    let highlights: string[] = [];
    if (inn.highlightsJson) {
      try {
        highlights = JSON.parse(inn.highlightsJson) as string[];
      } catch {
        highlights = [];
      }
    }

    return {
      id: inn.id,
      inningsNumber: inn.inningsNumber,
      battingTeam: inn.battingTeam,
      bowlingTeam: inn.bowlingTeam,
      totalRuns: inn.totalRuns,
      wickets: inn.wickets,
      legalBalls: inn.legalBalls,
      overs: formatOvers(inn.legalBalls),
      runRate,
      requiredRunRate: reqRunRate,
      target: inn.target,
      extras: {
        total: inn.extrasTotal,
        wides: inn.wides,
        noBalls: inn.noBalls,
        byes: inn.byes,
        legByes: inn.legByes,
      },
      isCompleted: inn.isCompleted,
      striker: inn.striker,
      nonStriker: inn.nonStriker,
      currentBowler: inn.bowler,
      battingScorecard: batting,
      bowlingScorecard: bowling,
      overSummary: worm,
      aiSummary: inn.aiSummary,
      highlights,
      topBatterSummary: inn.topBatterSummary,
      topBowlerSummary: inn.topBowlerSummary,
    };
  });

  const activeInnings =
    inningsDetails.find((i) => i.inningsNumber === match.currentInnings) ??
    inningsDetails[inningsDetails.length - 1] ??
    null;

  const lastSeq = match.balls.length > 0 ? match.balls[match.balls.length - 1].seq : 0;

  return {
    id: match.id,
    title: match.title,
    series: match.series,
    venue: match.venue,
    format: match.format,
    category: match.category,
    status: match.status,
    totalOvers: match.totalOvers,
    isSimulated: match.isSimulated,
    simulatorRunning: match.simulatorRunning,
    breakType: match.breakType,
    nextResumeAt: match.nextResumeAt,
    currentInnings: match.currentInnings,
    target: match.target,
    statusText: match.statusText,
    tossWinner: match.tossWinner,
    tossDecision: match.tossDecision,
    winnerTeam: match.winnerTeam,
    startTime: match.startTime,
    endedAt: match.endedAt,
    teamA: match.teamA,
    teamB: match.teamB,
    lastSeq,
    playingXI: {
      teamA: match.matchPlayers.filter((mp) => mp.teamId === match.teamAId).map((mp) => ({
        ...mp.player,
        isCaptain: mp.isCaptain,
        isViceCaptain: mp.isViceCaptain,
        isWicketKeeper: mp.isWicketKeeper,
        battingOrder: mp.battingOrder,
      })),
      teamB: match.matchPlayers.filter((mp) => mp.teamId === match.teamBId).map((mp) => ({
        ...mp.player,
        isCaptain: mp.isCaptain,
        isViceCaptain: mp.isViceCaptain,
        isWicketKeeper: mp.isWicketKeeper,
        battingOrder: mp.battingOrder,
      })),
    },
    innings: inningsDetails,
    activeInnings,
    recentBalls: match.balls.slice(-30).reverse().map(serializeBall),
  };
}

export async function buildGroundedMatchContext(matchId: string): Promise<GroundedMatchContext | null> {
  const detail = await getFullMatchDetail(matchId);
  if (!detail) return null;

  const allBatters = detail.innings.flatMap((i) => i.battingScorecard);
  const allBowlers = detail.innings.flatMap((i) => i.bowlingScorecard);

  const topBatters = [...allBatters].sort((a, b) => b.runs - a.runs).slice(0, 5);
  const topBowlers = [...allBowlers]
    .sort((a, b) => b.wickets - a.wickets || a.economy - b.economy)
    .slice(0, 5);

  const lastOverBalls = detail.recentBalls.slice(0, 6).reverse().map((b) => ({
    label: String(b.label),
    batter: String(b.batter),
    bowler: String(b.bowler),
    runs: Number(b.totalRuns),
    extraType: String(b.extraType),
    isWicket: Boolean(b.isWicket),
  }));

  return {
    matchId: detail.id,
    title: detail.title,
    venue: detail.venue,
    status: detail.status,
    statusText: detail.statusText,
    format: detail.format,
    totalOvers: detail.totalOvers,
    currentInnings: detail.currentInnings,
    target: detail.target,
    innings: detail.innings.map((i) => ({
      inningsNumber: i.inningsNumber,
      battingTeam: i.battingTeam.name,
      bowlingTeam: i.bowlingTeam.name,
      totalRuns: i.totalRuns,
      wickets: i.wickets,
      overs: i.overs,
      runRate: i.runRate,
      requiredRunRate: i.requiredRunRate,
      extrasTotal: i.extras.total,
      currentStriker: i.striker?.name ?? null,
      currentNonStriker: i.nonStriker?.name ?? null,
      currentBowler: i.currentBowler?.name ?? null,
      isCompleted: i.isCompleted,
    })),
    topBatters,
    topBowlers,
    lastOverBalls,
    totalBallsRecorded: detail.lastSeq,
  };
}
