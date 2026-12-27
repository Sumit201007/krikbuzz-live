import { prisma } from '../../config/prisma.js';
import { getPredictionBucket } from '../../utils/cricket.js';
import { AppError } from '../../utils/errors.js';
import { wsHub } from '../../websocket/hub.js';

export const VALID_BUCKETS = ['0-5', '6-10', '11+'] as const;
export type PredictionBucket = typeof VALID_BUCKETS[number];

export async function submitPrediction(input: {
  matchId: string;
  userId: string;
  innings: number;
  over: number;
  bucket: PredictionBucket;
}) {
  const match = await prisma.match.findUnique({ where: { id: input.matchId } });
  if (!match) throw new AppError(404, 'Match not found');
  if (match.status === 'COMPLETED') {
    throw new AppError(400, 'Cannot submit predictions for a completed match.');
  }
  if (input.over < 1 || input.over > match.totalOvers) {
    throw new AppError(400, `Over must be between 1 and ${match.totalOvers}.`);
  }

  // Over k (1-indexed) starts when any ball exists in ball.over === k - 1
  const existingBallInOver = await prisma.ball.findFirst({
    where: {
      matchId: input.matchId,
      inningsNumber: input.innings,
      over: input.over - 1,
    },
    select: { id: true },
  });

  if (existingBallInOver) {
    throw new AppError(
      409,
      `Predictions for innings ${input.innings}, over ${input.over} are locked because the over has already started.`
    );
  }

  // Check if user already submitted for this over
  const existing = await prisma.prediction.findUnique({
    where: {
      matchId_userId_innings_over: {
        matchId: input.matchId,
        userId: input.userId,
        innings: input.innings,
        over: input.over,
      },
    },
  });

  if (existing) {
    throw new AppError(
      409,
      `You have already submitted a prediction for innings ${input.innings}, over ${input.over}.`
    );
  }

  const prediction = await prisma.prediction.create({
    data: {
      matchId: input.matchId,
      userId: input.userId,
      innings: input.innings,
      over: input.over,
      bucket: input.bucket,
      status: 'PENDING',
    },
  });

  return prediction;
}

export async function lockOverPredictions(matchId: string, innings: number, overNumber1Based: number): Promise<number> {
  const result = await prisma.prediction.updateMany({
    where: {
      matchId,
      innings,
      over: overNumber1Based,
      status: 'PENDING',
    },
    data: { status: 'LOCKED' },
  });
  return result.count;
}

export async function scoreOverPredictions(
  matchId: string,
  innings: number,
  overNumber1Based: number
): Promise<{ actualRuns: number; bucket: string; scoredCount: number }> {
  const overBalls = await prisma.ball.findMany({
    where: {
      matchId,
      inningsNumber: innings,
      over: overNumber1Based - 1,
    },
    select: { totalRuns: true },
  });

  const actualRuns = overBalls.reduce((sum, b) => sum + b.totalRuns, 0);
  const actualBucket = getPredictionBucket(actualRuns);

  // Transaction-safe, idempotent scoring (only PENDING or LOCKED predictions are scored)
  const scoredCount = await prisma.$transaction(async (tx) => {
    const predictions = await tx.prediction.findMany({
      where: {
        matchId,
        innings,
        over: overNumber1Based,
        status: { in: ['PENDING', 'LOCKED'] },
      },
    });

    if (predictions.length === 0) return 0;

    const now = new Date();
    for (const pred of predictions) {
      const isCorrect = pred.bucket === actualBucket;
      const pointsAwarded = isCorrect ? 10 : 0;

      // Atomic conditional update prevents double scoring across concurrent calls
      const updated = await tx.prediction.updateMany({
        where: {
          id: pred.id,
          status: { in: ['PENDING', 'LOCKED'] },
        },
        data: {
          status: 'SCORED',
          actualRuns,
          isCorrect,
          pointsAwarded,
          scoredAt: now,
        },
      });

      if (updated.count === 0) continue;

      // Update leaderboard rows across match scope & GLOBAL scope for DAILY/WEEKLY/OVERALL
      for (const scopeKey of [matchId, 'GLOBAL']) {
        for (const period of ['OVERALL', 'WEEKLY', 'DAILY'] as const) {
          const existingLb = await tx.leaderboard.findUnique({
            where: {
              userId_scopeKey_period: {
                userId: pred.userId,
                scopeKey,
                period,
              },
            },
          });

          const totalPoints = (existingLb?.totalPoints ?? 0) + pointsAwarded;
          const correctPredictions = (existingLb?.correctPredictions ?? 0) + (isCorrect ? 1 : 0);
          const totalPredictions = (existingLb?.totalPredictions ?? 0) + 1;
          const accuracy = Number(((correctPredictions / totalPredictions) * 100).toFixed(1));

          await tx.leaderboard.upsert({
            where: {
              userId_scopeKey_period: {
                userId: pred.userId,
                scopeKey,
                period,
              },
            },
            update: {
              totalPoints,
              correctPredictions,
              totalPredictions,
              accuracy,
            },
            create: {
              userId: pred.userId,
              scopeKey,
              period,
              totalPoints,
              correctPredictions,
              totalPredictions,
              accuracy,
            },
          });
        }
      }
    }

    return predictions.length;
  });

  if (scoredCount > 0) {
    await wsHub.publish({
      type: 'prediction_scored',
      matchId,
      innings,
      over: overNumber1Based,
      actualRuns,
      bucket: actualBucket,
    });
  }

  return { actualRuns, bucket: actualBucket, scoredCount };
}

export async function getLeaderboard(options: {
  scopeKey: string;
  period: 'DAILY' | 'WEEKLY' | 'OVERALL';
  limit?: number;
}) {
  const rows = await prisma.leaderboard.findMany({
    where: {
      scopeKey: options.scopeKey,
      period: options.period,
    },
    orderBy: [
      { totalPoints: 'desc' },
      { accuracy: 'desc' },
      { correctPredictions: 'desc' },
    ],
    take: options.limit ?? 50,
    include: {
      user: { select: { id: true, name: true, email: true, role: true } },
    },
  });

  return rows.map((row, idx) => ({
    rank: idx + 1,
    userId: row.userId,
    username: row.user.name,
    name: row.user.name,
    totalPoints: row.totalPoints,
    points: row.totalPoints,
    correctPredictions: row.correctPredictions,
    totalPredictions: row.totalPredictions,
    accuracy: row.accuracy,
    period: row.period,
    scopeKey: row.scopeKey,
    updatedAt: row.updatedAt,
  }));
}
