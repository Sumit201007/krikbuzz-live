import { ExtraType, WicketType } from '@prisma/client';
import { prisma } from '../../config/prisma.js';
import { env } from '../../config/env.js';
import {
  calculateRequiredRunRate,
  calculateRunRate,
  computeBattingScorecard,
  computeBowlingScorecard,
  formatOvers,
  generateDeterministicCommentary,
} from '../../utils/cricket.js';
import { serializeBall, wsHub } from '../../websocket/hub.js';
import { generateBallCommentary, generateInningsSummary } from '../ai/ai.service.js';
import { lockOverPredictions, scoreOverPredictions } from '../predictions/predictions.service.js';
import { redisManager } from '../../config/redis.js';

interface SimOutcome {
  runsOffBat: number;
  extraRuns: number;
  extraType: ExtraType;
  isLegal: boolean;
  isWicket: boolean;
  wicketType: WicketType | null;
}

function rollDeliveryOutcome(): SimOutcome {
  const r = Math.random();
  if (r < 0.045) {
    return { runsOffBat: 0, extraRuns: 1, extraType: ExtraType.WIDE, isLegal: false, isWicket: false, wicketType: null };
  }
  if (r < 0.07) {
    const batRuns = Math.random() < 0.3 ? 4 : Math.random() < 0.5 ? 1 : 0;
    return { runsOffBat: batRuns, extraRuns: 1, extraType: ExtraType.NO_BALL, isLegal: false, isWicket: false, wicketType: null };
  }
  if (r < 0.09) {
    return { runsOffBat: 0, extraRuns: Math.random() < 0.5 ? 1 : 2, extraType: ExtraType.LEG_BYE, isLegal: true, isWicket: false, wicketType: null };
  }
  if (r < 0.105) {
    return { runsOffBat: 0, extraRuns: 1, extraType: ExtraType.BYE, isLegal: true, isWicket: false, wicketType: null };
  }
  if (r < 0.16) {
    const wicketTypes: WicketType[] = [
      WicketType.CAUGHT,
      WicketType.BOWLED,
      WicketType.LBW,
      WicketType.CAUGHT,
      WicketType.STUMPED,
      WicketType.RUN_OUT,
    ];
    return {
      runsOffBat: 0,
      extraRuns: 0,
      extraType: ExtraType.NONE,
      isLegal: true,
      isWicket: true,
      wicketType: wicketTypes[Math.floor(Math.random() * wicketTypes.length)],
    };
  }
  if (r < 0.44) return { runsOffBat: 0, extraRuns: 0, extraType: ExtraType.NONE, isLegal: true, isWicket: false, wicketType: null };
  if (r < 0.72) return { runsOffBat: 1, extraRuns: 0, extraType: ExtraType.NONE, isLegal: true, isWicket: false, wicketType: null };
  if (r < 0.83) return { runsOffBat: 2, extraRuns: 0, extraType: ExtraType.NONE, isLegal: true, isWicket: false, wicketType: null };
  if (r < 0.85) return { runsOffBat: 3, extraRuns: 0, extraType: ExtraType.NONE, isLegal: true, isWicket: false, wicketType: null };
  if (r < 0.945) return { runsOffBat: 4, extraRuns: 0, extraType: ExtraType.NONE, isLegal: true, isWicket: false, wicketType: null };
  return { runsOffBat: 6, extraRuns: 0, extraType: ExtraType.NONE, isLegal: true, isWicket: false, wicketType: null };
}

class MatchSimulator {
  private timers = new Map<string, NodeJS.Timeout>();
  private inFlight = new Set<string>();

  isRunning(matchId: string): boolean {
    return this.timers.has(matchId);
  }

  async start(matchId: string, intervalMs = env.SIMULATOR_INTERVAL_MS): Promise<boolean> {
    if (this.timers.has(matchId)) return true;

    const match = await prisma.match.findUnique({ where: { id: matchId } });
    if (!match) return false;

    await prisma.match.update({
      where: { id: matchId },
      data: {
        status: match.status === 'UPCOMING' ? 'LIVE' : match.status,
        simulatorRunning: true,
        isSimulated: true,
      },
    });

    const timer = setInterval(() => {
      void this.tick(matchId);
    }, intervalMs);

    this.timers.set(matchId, timer);
    console.log(`[Simulator] Started match "${matchId}" (interval=${intervalMs}ms)`);
    return true;
  }

  async stop(matchId: string): Promise<void> {
    const timer = this.timers.get(matchId);
    if (timer) {
      clearInterval(timer);
      this.timers.delete(matchId);
    }
    await prisma.match.updateMany({
      where: { id: matchId },
      data: { simulatorRunning: false },
    });
    console.log(`[Simulator] Stopped match "${matchId}"`);
  }

  async restart(matchId: string, intervalMs = env.SIMULATOR_INTERVAL_MS): Promise<void> {
    await this.stop(matchId);
    await this.resetDemoMatch(matchId);
    await this.start(matchId, intervalMs);
  }

  async resetDemoMatch(matchId: string): Promise<void> {
    const match = await prisma.match.findUnique({
      where: { id: matchId },
      include: {
        teamA: true,
        teamB: true,
        matchPlayers: { orderBy: { battingOrder: 'asc' } },
      },
    });
    if (!match) return;

    const teamAPlayers = match.matchPlayers.filter((p) => p.teamId === match.teamAId);
    const teamBPlayers = match.matchPlayers.filter((p) => p.teamId === match.teamBId);
    if (teamAPlayers.length < 2 || teamBPlayers.length < 2) return;

    await prisma.$transaction(async (tx) => {
      await tx.aICommentary.deleteMany({ where: { matchId } });
      await tx.ball.deleteMany({ where: { matchId } });
      await tx.innings.deleteMany({ where: { matchId } });

      await tx.innings.create({
        data: {
          matchId,
          inningsNumber: 1,
          battingTeamId: match.teamAId,
          bowlingTeamId: match.teamBId,
          strikerId: teamAPlayers[0].playerId,
          nonStrikerId: teamAPlayers[1].playerId,
          currentBowlerId: teamBPlayers[teamBPlayers.length - 1].playerId,
        },
      });

      await tx.match.update({
        where: { id: matchId },
        data: {
          status: 'LIVE',
          currentInnings: 1,
          target: null,
          winnerTeamId: null,
          endedAt: null,
          breakType: 'NONE',
          nextResumeAt: null,
          statusText: `${match.teamA.shortName} batting first • Fresh simulated innings`,
        },
      });
    });

    await redisManager.delCache(`match:${matchId}`);
    await wsHub.publish({ type: 'match_reset', matchId });
  }

  async tick(matchId: string): Promise<void> {
    if (this.inFlight.has(matchId)) return;
    this.inFlight.add(matchId);

    try {
      // Check enforced 3-min innings break or 10-min between-match break
      const current = await prisma.match.findUnique({
        where: { id: matchId },
        select: { id: true, breakType: true, nextResumeAt: true, currentInnings: true, target: true },
      });
      if (!current) return;

      if (current.breakType !== 'NONE' && current.nextResumeAt) {
        if (Date.now() < current.nextResumeAt.getTime()) {
          // Still in break window — do not generate deliveries
          return;
        }
        const finishedBreak = current.breakType;
        if (finishedBreak === 'MATCH_BREAK') {
          await this.resetDemoMatch(matchId);
          await wsHub.publish({
            type: 'notification',
            matchId,
            event: 'MATCH_START',
            title: 'Next Match Live!',
            body: '10-minute break complete. The next match is underway!',
          });
          return;
        }
        await prisma.match.update({
          where: { id: matchId },
          data: {
            breakType: 'NONE',
            nextResumeAt: null,
            statusText: `Innings ${current.currentInnings} underway${current.target ? ` • Target ${current.target}` : ''}`,
          },
        });
        await redisManager.delCache(`match:${matchId}`);
        await wsHub.publish({
          type: 'notification',
          matchId,
          event: 'INNINGS_START',
          title: `Innings ${current.currentInnings} Starting!`,
          body: '3-minute innings break complete. Play resumes now!',
        });
      }

      const result = await this.generateNextBall(matchId);
      if (!result) return;

      // Broadcast ball immediately (never blocked by AI commentary)
      await wsHub.publish({
        type: 'ball',
        seq: result.serializedBall.seq as number,
        matchId,
        ball: result.serializedBall,
      });

      await wsHub.publish({
        type: 'scoreboard',
        matchId,
        scoreboard: result.scoreboard,
      });

      // Notify on wicket
      if (result.serializedBall.isWicket) {
        await wsHub.publish({
          type: 'notification',
          matchId,
          event: 'WICKET',
          title: `WICKET! ${result.scoreboard.battingTeamShort}`,
          body: `${result.serializedBall.batter} dismissed (${result.serializedBall.wicketType}) by ${result.serializedBall.bowler}`,
        });
      }

      // Trigger async AI commentary enrichment (fire-and-forget)
      void this.enrichBallCommentaryAsync(result.ballRecordId, matchId, result.seq, {
        over: result.over,
        ballInOver: result.ballInOver,
        batterName: result.batterName,
        bowlerName: result.bowlerName,
        runsOffBat: result.runsOffBat,
        extraRuns: result.extraRuns,
        totalRuns: result.totalRuns,
        extraType: result.extraType,
        isWicket: result.isWicket,
        wicketType: result.wicketType,
      });

      // Handle prediction locking/scoring & innings transitions
      if (result.isFirstBallOfOver) {
        await lockOverPredictions(matchId, result.inningsNumber, result.over + 1);
      }
      if (result.completedOverNumber !== null) {
        await scoreOverPredictions(matchId, result.inningsNumber, result.completedOverNumber);
      }
      if (result.inningsEnded) {
        await this.handleInningsSummaryAsync(matchId, result.inningsNumber);
        await wsHub.publish({
          type: 'notification',
          matchId,
          event: result.matchEnded ? 'MATCH_END' : 'INNINGS_END',
          title: result.matchEnded ? 'Match Completed • 10 Min Break!' : `Innings ${result.inningsNumber} Ended • 3 Min Break!`,
          body: result.statusText,
        });
      }
    } catch (err) {
      console.error(`[Simulator] Error generating ball for "${matchId}":`, err);
    } finally {
      this.inFlight.delete(matchId);
    }
  }

  async generateNextBall(matchId: string) {
    return prisma.$transaction(async (tx) => {
      const match = await tx.match.findUnique({
        where: { id: matchId },
        include: {
          teamA: true,
          teamB: true,
          matchPlayers: {
            orderBy: { battingOrder: 'asc' },
            include: { player: true },
          },
          innings: {
            orderBy: { inningsNumber: 'asc' },
            include: { battingTeam: true, bowlingTeam: true },
          },
        },
      });

      if (!match || match.status === 'COMPLETED') {
        if (match && matchId === env.DEMO_MATCH_ID) {
          return null;
        }
        return null;
      }

      let activeInnings = match.innings.find((i) => i.inningsNumber === match.currentInnings);
      const teamAPlayers = match.matchPlayers.filter((p) => p.teamId === match.teamAId);
      const teamBPlayers = match.matchPlayers.filter((p) => p.teamId === match.teamBId);
      if (teamAPlayers.length < 2 || teamBPlayers.length < 2) {
        return null;
      }

      // Bootstrap innings 1 if missing
      if (!activeInnings) {
        const created = await tx.innings.create({
          data: {
            matchId: match.id,
            inningsNumber: 1,
            battingTeamId: match.teamAId,
            bowlingTeamId: match.teamBId,
            strikerId: teamAPlayers[0].playerId,
            nonStrikerId: teamAPlayers[1].playerId,
            currentBowlerId: teamBPlayers[teamBPlayers.length - 1].playerId,
          },
          include: { battingTeam: true, bowlingTeam: true },
        });
        activeInnings = created;
      }

      if (activeInnings.isCompleted) return null;

      const battingSquad = match.matchPlayers.filter((p) => p.teamId === activeInnings!.battingTeamId);
      const bowlingSquad = match.matchPlayers.filter((p) => p.teamId === activeInnings!.bowlingTeamId);

      // Ensure striker, nonStriker, bowler exist
      const bowlerCandidates = bowlingSquad.filter(
        (p) => p.player.role === 'BOWLER' || p.player.role === 'ALL_ROUNDER'
      );
      const bowlingPool = bowlerCandidates.length >= 2 ? bowlerCandidates : bowlingSquad;

      let strikerId = activeInnings.strikerId ?? battingSquad[0].playerId;
      let nonStrikerId = activeInnings.nonStrikerId ?? battingSquad[1].playerId;
      let bowlerId = activeInnings.currentBowlerId ?? bowlingPool[bowlingPool.length - 1].playerId;

      const batterPlayer = battingSquad.find((p) => p.playerId === strikerId)?.player ?? battingSquad[0].player;
      const bowlerPlayer = bowlingSquad.find((p) => p.playerId === bowlerId)?.player ?? bowlingPool[0].player;

      const lastBall = await tx.ball.findFirst({
        where: { matchId },
        orderBy: { seq: 'desc' },
        select: { seq: true },
      });
      const nextSeq = (lastBall?.seq ?? 0) + 1;

      const over = Math.floor(activeInnings.legalBalls / 6);
      const currentLegalInOver = activeInnings.legalBalls % 6;
      const isFirstBallOfOver =
        (await tx.ball.count({
          where: { matchId, inningsNumber: activeInnings.inningsNumber, over },
        })) === 0;

      const outcome = rollDeliveryOutcome();
      const ballInOver = Math.min(6, currentLegalInOver + 1);
      const totalRuns = outcome.runsOffBat + outcome.extraRuns;

      const baseCommentary = generateDeterministicCommentary({
        over,
        ballInOver,
        batterName: batterPlayer.name,
        bowlerName: bowlerPlayer.name,
        runsOffBat: outcome.runsOffBat,
        extraRuns: outcome.extraRuns,
        extraType: outcome.extraType,
        isWicket: outcome.isWicket,
        wicketType: outcome.wicketType,
      });

      const ballRecord = await tx.ball.create({
        data: {
          matchId,
          inningsId: activeInnings.id,
          seq: nextSeq,
          inningsNumber: activeInnings.inningsNumber,
          over,
          ballInOver,
          isLegal: outcome.isLegal,
          runsOffBat: outcome.runsOffBat,
          extraRuns: outcome.extraRuns,
          totalRuns,
          extraType: outcome.extraType,
          isWicket: outcome.isWicket,
          wicketType: outcome.wicketType,
          batterId: batterPlayer.id,
          bowlerId: bowlerPlayer.id,
          dismissedPlayerId: outcome.isWicket ? batterPlayer.id : null,
          commentary: baseCommentary,
        },
        include: {
          batter: { select: { id: true, name: true } },
          bowler: { select: { id: true, name: true } },
          dismissedPlayer: { select: { id: true, name: true } },
        },
      });

      const newTotalRuns = activeInnings.totalRuns + totalRuns;
      const newWickets = activeInnings.wickets + (outcome.isWicket ? 1 : 0);
      const newLegalBalls = activeInnings.legalBalls + (outcome.isLegal ? 1 : 0);
      const newExtrasTotal = activeInnings.extrasTotal + outcome.extraRuns;
      const newWides = activeInnings.wides + (outcome.extraType === ExtraType.WIDE ? outcome.extraRuns : 0);
      const newNoBalls = activeInnings.noBalls + (outcome.extraType === ExtraType.NO_BALL ? outcome.extraRuns : 0);
      const newByes = activeInnings.byes + (outcome.extraType === ExtraType.BYE ? outcome.extraRuns : 0);
      const newLegByes = activeInnings.legByes + (outcome.extraType === ExtraType.LEG_BYE ? outcome.extraRuns : 0);

      // Handle wicket & strike rotation
      if (outcome.isWicket && newWickets < 10) {
        const dismissedIds = new Set(
          (
            await tx.ball.findMany({
              where: { matchId, inningsId: activeInnings.id, isWicket: true },
              select: { dismissedPlayerId: true },
            })
          )
            .map((b) => b.dismissedPlayerId)
            .filter(Boolean) as string[]
        );
        const nextBatter = battingSquad.find(
          (p) => !dismissedIds.has(p.playerId) && p.playerId !== nonStrikerId && p.playerId !== strikerId
        );
        if (nextBatter) strikerId = nextBatter.playerId;
      } else if (!outcome.isWicket && (outcome.runsOffBat % 2 === 1 || (outcome.extraType !== 'WIDE' && outcome.extraType !== 'NO_BALL' && outcome.extraRuns % 2 === 1))) {
        [strikerId, nonStrikerId] = [nonStrikerId, strikerId];
      }

      const overFinished = outcome.isLegal && newLegalBalls % 6 === 0;
      const completedOverNumber = overFinished ? Math.floor(newLegalBalls / 6) : null;

      if (overFinished) {
        [strikerId, nonStrikerId] = [nonStrikerId, strikerId];
        // Rotate bowler so the same bowler doesn't bowl consecutive overs
        const nextIdx = (Math.floor(newLegalBalls / 6) + bowlingPool.length - 1) % bowlingPool.length;
        bowlerId = bowlingPool[nextIdx].playerId;
      }

      const maxBalls = match.totalOvers * 6;
      const targetChased = activeInnings.inningsNumber === 2 && match.target !== null && newTotalRuns >= match.target;
      const inningsEnded = newWickets >= 10 || newLegalBalls >= maxBalls || targetChased;

      await tx.innings.update({
        where: { id: activeInnings.id },
        data: {
          totalRuns: newTotalRuns,
          wickets: newWickets,
          legalBalls: newLegalBalls,
          extrasTotal: newExtrasTotal,
          wides: newWides,
          noBalls: newNoBalls,
          byes: newByes,
          legByes: newLegByes,
          strikerId,
          nonStrikerId,
          currentBowlerId: bowlerId,
          isCompleted: inningsEnded,
        },
      });

      let statusText = `${activeInnings.battingTeam.shortName} ${newTotalRuns}/${newWickets} (${formatOvers(newLegalBalls)} ov) • Simulated live`;
      let matchEnded = false;
      let nextTarget = match.target;

      if (inningsEnded && activeInnings.inningsNumber === 1) {
        nextTarget = newTotalRuns + 1;
        const resumeAt = new Date(Date.now() + env.INNINGS_BREAK_MS);
        const breakMin = Math.round(env.INNINGS_BREAK_MS / 60000);
        statusText = `Innings Break (${breakMin} min) • ${activeInnings.bowlingTeam.shortName} need ${nextTarget} runs to win`;

        const secondBatSquad = match.matchPlayers.filter((p) => p.teamId === activeInnings!.bowlingTeamId);
        const secondBowlSquad = match.matchPlayers.filter((p) => p.teamId === activeInnings!.battingTeamId);
        await tx.innings.create({
          data: {
            matchId,
            inningsNumber: 2,
            battingTeamId: activeInnings.bowlingTeamId,
            bowlingTeamId: activeInnings.battingTeamId,
            target: nextTarget,
            strikerId: secondBatSquad[0].playerId,
            nonStrikerId: secondBatSquad[1].playerId,
            currentBowlerId: secondBowlSquad[secondBowlSquad.length - 1].playerId,
          },
        });

        await tx.match.update({
          where: { id: matchId },
          data: {
            currentInnings: 2,
            target: nextTarget,
            breakType: 'INNINGS_BREAK',
            nextResumeAt: resumeAt,
            statusText,
          },
        });
      } else if (inningsEnded && activeInnings.inningsNumber === 2) {
        matchEnded = true;
        let winnerTeamId: string | null = null;
        if (match.target && newTotalRuns >= match.target) {
          winnerTeamId = activeInnings.battingTeamId;
          statusText = `${activeInnings.battingTeam.name} won by ${10 - newWickets} wicket${10 - newWickets === 1 ? '' : 's'}!`;
        } else if (match.target && newTotalRuns === match.target - 1) {
          statusText = 'Match Tied!';
        } else {
          winnerTeamId = activeInnings.bowlingTeamId;
          const margin = (match.target ?? newTotalRuns + 1) - 1 - newTotalRuns;
          statusText = `${activeInnings.bowlingTeam.name} won by ${margin} run${margin === 1 ? '' : 's'}!`;
        }

        const isDemo = matchId === env.DEMO_MATCH_ID;
        const nextMatchAt = isDemo ? new Date(Date.now() + env.MATCH_BREAK_MS) : null;
        const breakMin = Math.round(env.MATCH_BREAK_MS / 60000);

        await tx.match.update({
          where: { id: matchId },
          data: {
            status: isDemo ? 'LIVE' : 'COMPLETED',
            winnerTeamId,
            breakType: isDemo ? 'MATCH_BREAK' : 'NONE',
            nextResumeAt: nextMatchAt,
            statusText: isDemo ? `${statusText} • ${breakMin} min break before 2nd match` : statusText,
            endedAt: new Date(),
          },
        });
      } else {
        await tx.match.update({
          where: { id: matchId },
          data: { statusText },
        });
      }

      await redisManager.delCache(`match:${matchId}`);

      const scoreboard = {
        matchId,
        inningsNumber: activeInnings.inningsNumber,
        battingTeamShort: activeInnings.battingTeam.shortName,
        battingTeamName: activeInnings.battingTeam.name,
        bowlingTeamShort: activeInnings.bowlingTeam.shortName,
        totalRuns: newTotalRuns,
        wickets: newWickets,
        legalBalls: newLegalBalls,
        overs: formatOvers(newLegalBalls),
        runRate: calculateRunRate(newTotalRuns, newLegalBalls),
        requiredRunRate: calculateRequiredRunRate(nextTarget, newTotalRuns, newLegalBalls, match.totalOvers),
        target: nextTarget,
        extrasTotal: newExtrasTotal,
        statusText,
        lastSeq: nextSeq,
      };

      return {
        ballRecordId: ballRecord.id,
        seq: nextSeq,
        inningsNumber: activeInnings.inningsNumber,
        over,
        ballInOver,
        batterName: batterPlayer.name,
        bowlerName: bowlerPlayer.name,
        runsOffBat: outcome.runsOffBat,
        extraRuns: outcome.extraRuns,
        totalRuns,
        extraType: outcome.extraType,
        isWicket: outcome.isWicket,
        wicketType: outcome.wicketType,
        isFirstBallOfOver,
        completedOverNumber,
        inningsEnded,
        matchEnded,
        statusText,
        serializedBall: serializeBall(ballRecord),
        scoreboard,
      };
    });
  }

  private async enrichBallCommentaryAsync(
    ballId: string,
    matchId: string,
    seq: number,
    ballData: {
      over: number;
      ballInOver: number;
      batterName: string;
      bowlerName: string;
      runsOffBat: number;
      extraRuns: number;
      totalRuns: number;
      extraType: 'NONE' | 'WIDE' | 'NO_BALL' | 'BYE' | 'LEG_BYE';
      isWicket: boolean;
      wicketType: string | null;
    }
  ): Promise<void> {
    try {
      const result = await generateBallCommentary(ballData);
      await prisma.aICommentary.upsert({
        where: { ballId },
        update: {
          text: result.text,
          provider: result.provider,
          model: result.model,
          isFallback: result.isFallback,
        },
        create: {
          ballId,
          matchId,
          text: result.text,
          provider: result.provider,
          model: result.model,
          isFallback: result.isFallback,
        },
      });

      if (!result.isFallback) {
        await prisma.ball.update({
          where: { id: ballId },
          data: { aiCommentaryText: result.text },
        });
        await wsHub.publish({
          type: 'commentary_update',
          matchId,
          ballId,
          seq,
          aiCommentary: result.text,
        });
      }
    } catch (err) {
      console.warn('[AI Commentary] Non-blocking enrichment failed:', (err as Error).message);
    }
  }

  private async handleInningsSummaryAsync(matchId: string, inningsNumber: number): Promise<void> {
    try {
      const match = await prisma.match.findUnique({ where: { id: matchId } });
      const inn = await prisma.innings.findUnique({
        where: { matchId_inningsNumber: { matchId, inningsNumber } },
        include: { battingTeam: true, bowlingTeam: true },
      });
      if (!match || !inn) return;

      const balls = await prisma.ball.findMany({
        where: { matchId, inningsNumber },
        include: {
          batter: { select: { id: true, name: true } },
          bowler: { select: { id: true, name: true } },
          dismissedPlayer: { select: { id: true, name: true } },
        },
      });
      const batters = computeBattingScorecard(balls).sort((a, b) => b.runs - a.runs);
      const bowlers = computeBowlingScorecard(balls).sort((a, b) => b.wickets - a.wickets || a.economy - b.economy);

      const summary = await generateInningsSummary({
        matchTitle: match.title,
        inningsNumber,
        battingTeam: inn.battingTeam.name,
        bowlingTeam: inn.bowlingTeam.name,
        totalRuns: inn.totalRuns,
        wickets: inn.wickets,
        overs: formatOvers(inn.legalBalls),
        extrasTotal: inn.extrasTotal,
        topBatter: batters[0] ?? null,
        topBowler: bowlers[0] ?? null,
        wicketsCount: inn.wickets,
        foursCount: balls.filter((b) => b.runsOffBat === 4).length,
        sixesCount: balls.filter((b) => b.runsOffBat === 6).length,
      });

      await prisma.innings.update({
        where: { id: inn.id },
        data: {
          aiSummary: summary.summary,
          highlightsJson: JSON.stringify(summary.highlights),
          topBatterSummary: summary.topBatterSummary,
          topBowlerSummary: summary.topBowlerSummary,
        },
      });

      await wsHub.publish({
        type: 'innings_summary',
        matchId,
        inningsNumber,
        summary,
      });
    } catch (err) {
      console.warn('[AI Summary] Failed:', (err as Error).message);
    }
  }

  async shutdown(): Promise<void> {
    for (const timer of this.timers.values()) {
      clearInterval(timer);
    }
    this.timers.clear();
  }
}

export const matchSimulator = new MatchSimulator();
