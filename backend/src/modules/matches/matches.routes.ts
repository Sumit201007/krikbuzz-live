import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/prisma.js';
import { redisManager } from '../../config/redis.js';
import { asyncHandler, AppError } from '../../utils/errors.js';
import { optionalAuth, requireAuth, requireRole } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { chatRateLimiter } from '../../middleware/rateLimit.js';
import { serializeBall, wsHub } from '../../websocket/hub.js';
import { buildGroundedMatchContext, getFullMatchDetail, getMatchSummaryList } from './matches.service.js';
import { getLeaderboard, submitPrediction, VALID_BUCKETS } from '../predictions/predictions.service.js';
import { answerMatchQuestion, moderateChatMessage } from '../ai/ai.service.js';
import { matchSimulator } from '../simulator/simulator.service.js';

export const matchesRouter = Router();

const param = (v: string | string[] | undefined): string => (Array.isArray(v) ? v[0] ?? '' : v ?? '');

// GET /api/matches
matchesRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const statusParam = typeof req.query.status === 'string' ? req.query.status.toUpperCase() : undefined;
    const validStatus =
      statusParam === 'UPCOMING' || statusParam === 'LIVE' || statusParam === 'COMPLETED'
        ? statusParam
        : undefined;

    const catParam = typeof req.query.category === 'string' ? req.query.category.toUpperCase() : undefined;
    const validCategory = catParam === 'IPL' || catParam === 'INTERNATIONAL' ? catParam : undefined;

    const fmtParam = typeof req.query.format === 'string' ? req.query.format.toUpperCase() : undefined;
    const validFormat = fmtParam === 'T20' || fmtParam === 'ODI' || fmtParam === 'TEST' ? fmtParam : undefined;

    const matches = await getMatchSummaryList({ status: validStatus, category: validCategory, format: validFormat });
    res.json({ matches });
  })
);

// GET /api/matches/:id
matchesRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const matchId = param(req.params.id);
    const cacheKey = `match:${matchId}`;
    const cached = await redisManager.getCache(cacheKey);
    if (cached) {
      res.json(JSON.parse(cached));
      return;
    }

    const detail = await getFullMatchDetail(matchId);
    if (!detail) {
      throw new AppError(404, `Match "${matchId}" not found.`);
    }

    await redisManager.setCache(cacheKey, JSON.stringify(detail), 2);
    res.json(detail);
  })
);

// GET /api/matches/:id/balls?since=<seq>
matchesRouter.get(
  '/:id/balls',
  asyncHandler(async (req, res) => {
    const matchId = param(req.params.id);
    const match = await prisma.match.findUnique({ where: { id: matchId }, select: { id: true } });
    if (!match) {
      throw new AppError(404, `Match "${matchId}" not found.`);
    }

    const sinceRaw = req.query.since;
    const since = sinceRaw !== undefined && !Number.isNaN(Number(sinceRaw)) ? Math.max(0, Math.floor(Number(sinceRaw))) : 0;
    const inningsFilter = req.query.innings ? Number(req.query.innings) : undefined;
    const overFilter = req.query.over !== undefined && req.query.over !== '' ? Number(req.query.over) : undefined;

    const where: Record<string, unknown> = {
      matchId,
      seq: { gt: since },
    };
    if (inningsFilter && !Number.isNaN(inningsFilter)) {
      where.inningsNumber = inningsFilter;
    }
    if (overFilter !== undefined && !Number.isNaN(overFilter)) {
      where.over = overFilter;
    }

    const balls = await prisma.ball.findMany({
      where,
      orderBy: { seq: 'asc' },
      include: {
        batter: { select: { id: true, name: true } },
        bowler: { select: { id: true, name: true } },
        dismissedPlayer: { select: { id: true, name: true } },
      },
      take: 1000,
    });

    res.json({ balls: balls.map(serializeBall) });
  })
);

// POST /api/matches/:id/predictions
const predictionSchema = z.object({
  innings: z.coerce.number().int().min(1).max(2),
  over: z.coerce.number().int().min(1).max(50),
  bucket: z.enum(VALID_BUCKETS),
});

matchesRouter.post(
  '/:id/predictions',
  requireAuth,
  validateBody(predictionSchema),
  asyncHandler(async (req, res) => {
    const { innings, over, bucket } = req.body as z.infer<typeof predictionSchema>;
    const prediction = await submitPrediction({
      matchId: param(req.params.id),
      userId: req.user!.id,
      innings,
      over,
      bucket,
    });

    res.status(201).json({ prediction });
  })
);

// GET /api/matches/:id/predictions
matchesRouter.get(
  '/:id/predictions',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const matchId = param(req.params.id);
    const match = await prisma.match.findUnique({
      where: { id: matchId },
      include: { innings: { orderBy: { inningsNumber: 'asc' } } },
    });
    if (!match) throw new AppError(404, 'Match not found');

    const activeInnings = match.innings.find((i) => i.inningsNumber === match.currentInnings);
    const currentOverStarted = activeInnings ? Math.floor(activeInnings.legalBalls / 6) + 1 : 1;
    const nextOpenOver = Math.min(match.totalOvers, currentOverStarted + 1);

    const userPredictions = req.user
      ? await prisma.prediction.findMany({
          where: { matchId, userId: req.user.id },
          orderBy: [{ innings: 'desc' }, { over: 'desc' }],
        })
      : [];

    res.json({
      matchId,
      currentInnings: match.currentInnings,
      totalOvers: match.totalOvers,
      nextOpenOver,
      predictions: userPredictions,
    });
  })
);

// GET /api/matches/:id/leaderboard
matchesRouter.get(
  '/:id/leaderboard',
  asyncHandler(async (req, res) => {
    const periodRaw = typeof req.query.period === 'string' ? req.query.period.toUpperCase() : 'OVERALL';
    const period =
      periodRaw === 'DAILY' || periodRaw === 'WEEKLY' || periodRaw === 'OVERALL'
        ? periodRaw
        : 'OVERALL';

    const leaderboard = await getLeaderboard({
      scopeKey: param(req.params.id),
      period,
    });

    res.json({ matchId: param(req.params.id), period, leaderboard });
  })
);

// GET /api/matches/:id/chat
matchesRouter.get(
  '/:id/chat',
  asyncHandler(async (req, res) => {
    const messages = await prisma.chatMessage.findMany({
      where: { matchId: param(req.params.id), isModerated: false },
      orderBy: { createdAt: 'asc' },
      take: 100,
      include: { user: { select: { id: true, name: true, role: true } } },
    });

    res.json({
      messages: messages.map((m) => ({
        id: m.id,
        matchId: m.matchId,
        userId: m.userId,
        username: m.user.name,
        userRole: m.user.role,
        text: m.text,
        createdAt: m.createdAt.toISOString(),
      })),
    });
  })
);

// POST /api/matches/:id/chat
const chatSchema = z.object({
  text: z.string().trim().min(1, 'Message cannot be empty').max(400, 'Message cannot exceed 400 characters'),
});

matchesRouter.post(
  '/:id/chat',
  requireAuth,
  chatRateLimiter,
  validateBody(chatSchema),
  asyncHandler(async (req, res) => {
    const matchId = param(req.params.id);
    const match = await prisma.match.findUnique({ where: { id: matchId }, select: { id: true } });
    if (!match) throw new AppError(404, 'Match not found');

    const { text } = req.body as z.infer<typeof chatSchema>;

    // AI + deterministic moderation check (blocks harmful content with HTTP 422)
    const mod = await moderateChatMessage(text);
    if (!mod.allowed) {
      await prisma.auditLog.create({
        data: {
          userId: req.user!.id,
          action: 'CHAT_BLOCKED',
          entity: 'ChatMessage',
          entityId: matchId,
          metadataJson: JSON.stringify({ provider: mod.provider, reason: mod.reason }),
        },
      });

      res.status(422).json({
        error: 'Message rejected by moderation',
        reason: mod.reason,
        provider: mod.provider,
      });
      return;
    }

    const message = await prisma.chatMessage.create({
      data: {
        matchId,
        userId: req.user!.id,
        text,
        isModerated: false,
      },
      include: { user: { select: { id: true, name: true, role: true } } },
    });

    const serialized = {
      id: message.id,
      matchId: message.matchId,
      userId: message.userId,
      username: message.user.name,
      userRole: message.user.role,
      text: message.text,
      createdAt: message.createdAt.toISOString(),
    };

    await wsHub.publish({
      type: 'chat',
      matchId,
      message: serialized,
    });

    res.status(201).json({ message: serialized });
  })
);

// POST /api/matches/:id/ask
const askSchema = z.object({
  question: z.string().trim().min(2, 'Please ask a question').max(400),
});

matchesRouter.post(
  '/:id/ask',
  optionalAuth,
  validateBody(askSchema),
  asyncHandler(async (req, res) => {
    const matchId = param(req.params.id);
    const { question } = req.body as z.infer<typeof askSchema>;

    const context = await buildGroundedMatchContext(matchId);
    if (!context) {
      throw new AppError(404, `Match "${matchId}" not found.`);
    }

    const result = await answerMatchQuestion(question, context);

    await prisma.askHistory.create({
      data: {
        matchId,
        userId: req.user?.id ?? null,
        question,
        answer: result.answer,
        provider: result.provider,
      },
    });

    res.json({
      answer: result.answer,
      provider: result.provider,
      model: result.model,
      isFallback: result.isFallback,
      groundedOnBalls: context.totalBallsRecorded,
    });
  })
);

// GET /api/matches/:id/ask/history
matchesRouter.get(
  '/:id/ask/history',
  asyncHandler(async (req, res) => {
    const history = await prisma.askHistory.findMany({
      where: { matchId: param(req.params.id) },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });
    res.json({ history: history.reverse() });
  })
);

// POST /api/matches/:id/simulate (ADMIN ONLY)
const simSchema = z
  .object({
    action: z.enum(['start', 'stop', 'restart', 'tick']).default('start'),
    intervalMs: z.coerce.number().int().min(250).max(15000).optional(),
  })
  .optional();

matchesRouter.post(
  '/:id/simulate',
  requireAuth,
  requireRole('ADMIN'),
  asyncHandler(async (req, res) => {
    const matchId = param(req.params.id);
    const match = await prisma.match.findUnique({ where: { id: matchId } });
    if (!match) throw new AppError(404, 'Match not found');

    const parsed = simSchema.safeParse(req.body ?? {});
    const action = parsed.success && parsed.data?.action ? parsed.data.action : 'start';
    const intervalMs = parsed.success ? parsed.data?.intervalMs : undefined;

    if (action === 'start') {
      await matchSimulator.start(matchId, intervalMs);
    } else if (action === 'stop') {
      await matchSimulator.stop(matchId);
    } else if (action === 'restart') {
      await matchSimulator.restart(matchId, intervalMs);
    } else if (action === 'tick') {
      await matchSimulator.tick(matchId);
    }

    await prisma.auditLog.create({
      data: {
        userId: req.user!.id,
        action: `SIMULATOR_${action.toUpperCase()}`,
        entity: 'Match',
        entityId: matchId,
        metadataJson: JSON.stringify({ intervalMs }),
      },
    });

    res.json({
      matchId,
      action,
      running: matchSimulator.isRunning(matchId),
      message: `Simulator ${action} executed for match "${matchId}".`,
    });
  })
);
