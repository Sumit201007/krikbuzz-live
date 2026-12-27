import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { env } from './config/env.js';
import { prisma } from './config/prisma.js';
import { redisManager } from './config/redis.js';
import { apiRateLimiter } from './middleware/rateLimit.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { matchesRouter } from './modules/matches/matches.routes.js';
import { adminRouter } from './modules/admin/admin.routes.js';
import { getLeaderboard } from './modules/predictions/predictions.service.js';
import { getAIStatus } from './modules/ai/ai.service.js';
import { asyncHandler } from './utils/errors.js';

export function createApp() {
  const app = express();

  const allowedOrigins = env.CORS_ORIGIN.split(',').map((s) => s.trim());
  app.use(helmet({ crossOriginResourcePolicy: false }));
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes('*') || allowedOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(null, true);
      },
      credentials: true,
    })
  );
  app.use(express.json({ limit: '1mb' }));
  if (env.NODE_ENV !== 'test') {
    app.use(morgan('dev'));
  }
  app.use('/api', apiRateLimiter);

  // Required Health endpoint
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      instance: env.INSTANCE_ID,
      redis: redisManager.isConnected ? 'connected' : 'fallback',
      ai: getAIStatus(),
      timestamp: new Date().toISOString(),
    });
  });

  // Core API routers
  app.use('/api/auth', authRouter);
  app.use('/api/matches', matchesRouter);
  app.use('/api/admin', adminRouter);

  // Global Leaderboard endpoint
  app.get(
    '/api/leaderboard',
    asyncHandler(async (req, res) => {
      const periodRaw = typeof req.query.period === 'string' ? req.query.period.toUpperCase() : 'OVERALL';
      const period =
        periodRaw === 'DAILY' || periodRaw === 'WEEKLY' || periodRaw === 'OVERALL'
          ? periodRaw
          : 'OVERALL';
      const leaderboard = await getLeaderboard({ scopeKey: 'GLOBAL', period });
      res.json({ scopeKey: 'GLOBAL', period, leaderboard });
    })
  );

  // Public Teams & Full Squads endpoint (IPL, ODI & T20I)
  app.get(
    '/api/teams',
    asyncHandler(async (req, res) => {
      const catRaw = typeof req.query.category === 'string' ? req.query.category.toUpperCase() : undefined;
      const category = catRaw === 'IPL' || catRaw === 'INTERNATIONAL' ? catRaw : undefined;
      const teams = await prisma.team.findMany({
        where: category ? { category } : undefined,
        orderBy: [{ category: 'asc' }, { name: 'asc' }],
        include: {
          players: {
            orderBy: [{ isCaptain: 'desc' }, { isViceCaptain: 'desc' }, { role: 'asc' }, { name: 'asc' }],
          },
        },
      });
      res.json({ teams });
    })
  );

  // Homepage Cricket News
  app.get(
    '/api/news',
    asyncHandler(async (_req, res) => {
      const articles = await prisma.newsArticle.findMany({
        orderBy: { publishedAt: 'desc' },
        take: 12,
      });
      res.json({ articles });
    })
  );

  // Public Top Performers summary across live/completed matches
  app.get(
    '/api/stats/top-performers',
    asyncHandler(async (_req, res) => {
      const demoBalls = await prisma.ball.findMany({
        where: { matchId: env.DEMO_MATCH_ID },
        include: {
          batter: { select: { id: true, name: true, team: { select: { shortName: true } } } },
          bowler: { select: { id: true, name: true, team: { select: { shortName: true } } } },
        },
      });

      const batMap = new Map<string, { name: string; team: string; runs: number; balls: number }>();
      const bowlMap = new Map<string, { name: string; team: string; wickets: number; runs: number; legalBalls: number }>();

      for (const b of demoBalls) {
        const bt = batMap.get(b.batterId) ?? { name: b.batter.name, team: b.batter.team.shortName, runs: 0, balls: 0 };
        bt.runs += b.runsOffBat;
        if (b.extraType !== 'WIDE') bt.balls += 1;
        batMap.set(b.batterId, bt);

        const bw = bowlMap.get(b.bowlerId) ?? { name: b.bowler.name, team: b.bowler.team.shortName, wickets: 0, runs: 0, legalBalls: 0 };
        if (b.isWicket && b.wicketType !== 'RUN_OUT') bw.wickets += 1;
        if (b.extraType !== 'BYE' && b.extraType !== 'LEG_BYE') bw.runs += b.totalRuns;
        if (b.isLegal) bw.legalBalls += 1;
        bowlMap.set(b.bowlerId, bw);
      }

      res.json({
        topBatters: Array.from(batMap.values()).sort((a, b) => b.runs - a.runs).slice(0, 5),
        topBowlers: Array.from(bowlMap.values())
          .sort((a, b) => b.wickets - a.wickets || a.runs - b.runs)
          .slice(0, 5),
      });
    })
  );

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
