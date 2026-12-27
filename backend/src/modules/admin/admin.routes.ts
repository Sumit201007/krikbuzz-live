import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/prisma.js';
import { asyncHandler, AppError } from '../../utils/errors.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { wsHub } from '../../websocket/hub.js';
import { matchSimulator } from '../simulator/simulator.service.js';
import { getAIStatus } from '../ai/ai.service.js';
import { redisManager } from '../../config/redis.js';

export const adminRouter = Router();

// All admin routes require ADMIN role
adminRouter.use(requireAuth, requireRole('ADMIN'));

adminRouter.get(
  '/overview',
  asyncHandler(async (_req, res) => {
    const [
      totalUsers,
      totalMatches,
      liveMatches,
      totalBalls,
      totalPredictions,
      totalMessages,
      blockedMessages,
      recentLogs,
    ] = await Promise.all([
      prisma.user.count(),
      prisma.match.count(),
      prisma.match.count({ where: { status: 'LIVE' } }),
      prisma.ball.count(),
      prisma.prediction.count(),
      prisma.chatMessage.count(),
      prisma.auditLog.count({ where: { action: 'CHAT_BLOCKED' } }),
      prisma.auditLog.findMany({
        orderBy: { createdAt: 'desc' },
        take: 25,
        include: { user: { select: { name: true, email: true } } },
      }),
    ]);

    const wsStats = wsHub.getConnectionStats();

    res.json({
      metrics: {
        totalUsers,
        activeUsers: Math.max(wsStats.totalClients, 1),
        totalMatches,
        liveMatches,
        totalBalls,
        totalPredictions,
        totalMessages,
        blockedMessages,
      },
      websocket: wsStats,
      redisConnected: redisManager.isConnected,
      ai: getAIStatus(),
      recentLogs,
    });
  })
);

adminRouter.get(
  '/users',
  asyncHandler(async (_req, res) => {
    const users = await prisma.user.findMany({
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        createdAt: true,
        _count: { select: { predictions: true, chatMessages: true } },
      },
    });
    res.json({ users });
  })
);

adminRouter.get(
  '/teams',
  asyncHandler(async (_req, res) => {
    const teams = await prisma.team.findMany({
      orderBy: { name: 'asc' },
      include: { players: { orderBy: { name: 'asc' } } },
    });
    res.json({ teams });
  })
);

const createTeamSchema = z.object({
  name: z.string().trim().min(2).max(60),
  shortName: z.string().trim().min(2).max(5).toUpperCase(),
  countryCode: z.string().trim().min(2).max(3).toUpperCase(),
  flagEmoji: z.string().trim().max(8).default('🏏'),
  primaryColor: z.string().trim().regex(/^#[0-9A-Fa-f]{6}$/).default('#16A34A'),
});

adminRouter.post(
  '/teams',
  validateBody(createTeamSchema),
  asyncHandler(async (req, res) => {
    const team = await prisma.team.create({ data: req.body });
    await prisma.auditLog.create({
      data: { userId: req.user!.id, action: 'CREATE_TEAM', entity: 'Team', entityId: team.id },
    });
    res.status(201).json({ team });
  })
);

const createPlayerSchema = z.object({
  name: z.string().trim().min(2).max(80),
  teamId: z.string().min(1),
  role: z.enum(['BATTER', 'BOWLER', 'ALL_ROUNDER', 'WICKET_KEEPER']),
  battingStyle: z.string().default('Right-hand bat'),
  bowlingStyle: z.string().default('Right-arm medium'),
});

adminRouter.post(
  '/players',
  validateBody(createPlayerSchema),
  asyncHandler(async (req, res) => {
    const player = await prisma.player.create({ data: req.body });
    await prisma.auditLog.create({
      data: { userId: req.user!.id, action: 'CREATE_PLAYER', entity: 'Player', entityId: player.id },
    });
    res.status(201).json({ player });
  })
);

const createMatchSchema = z.object({
  id: z.string().trim().min(2).max(50).regex(/^[a-z0-9-]+$/).optional(),
  title: z.string().trim().min(3).max(120),
  series: z.string().trim().default('Krikbuzz Live Series'),
  venue: z.string().trim().min(2).max(120),
  format: z.enum(['T20', 'ODI', 'TEST']).default('T20'),
  totalOvers: z.coerce.number().int().min(1).max(50).default(20),
  teamAId: z.string().min(1),
  teamBId: z.string().min(1),
  status: z.enum(['UPCOMING', 'LIVE', 'COMPLETED']).default('UPCOMING'),
  isSimulated: z.boolean().default(true),
});

adminRouter.post(
  '/matches',
  validateBody(createMatchSchema),
  asyncHandler(async (req, res) => {
    const data = req.body as z.infer<typeof createMatchSchema>;
    if (data.teamAId === data.teamBId) {
      throw new AppError(400, 'Team A and Team B must be different.');
    }

    const slugId =
      data.id ??
      `${data.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 32)}-${Date.now().toString(36).slice(-4)}`;

    const match = await prisma.match.create({
      data: {
        id: slugId,
        title: data.title,
        series: data.series,
        venue: data.venue,
        format: data.format,
        totalOvers: data.totalOvers,
        teamAId: data.teamAId,
        teamBId: data.teamBId,
        status: data.status,
        isSimulated: data.isSimulated,
        statusText: data.status === 'LIVE' ? 'Live match starting' : 'Scheduled match',
      },
      include: { teamA: true, teamB: true },
    });

    // Attach team squads automatically to MatchPlayer if available
    const [teamAPlayers, teamBPlayers] = await Promise.all([
      prisma.player.findMany({ where: { teamId: data.teamAId }, take: 11 }),
      prisma.player.findMany({ where: { teamId: data.teamBId }, take: 11 }),
    ]);

    const squadData = [
      ...teamAPlayers.map((p, i) => ({ matchId: match.id, teamId: data.teamAId, playerId: p.id, battingOrder: i + 1, isCaptain: i === 0 })),
      ...teamBPlayers.map((p, i) => ({ matchId: match.id, teamId: data.teamBId, playerId: p.id, battingOrder: i + 1, isCaptain: i === 0 })),
    ];
    if (squadData.length > 0) {
      await prisma.matchPlayer.createMany({ data: squadData, skipDuplicates: true });
    }

    await prisma.auditLog.create({
      data: { userId: req.user!.id, action: 'CREATE_MATCH', entity: 'Match', entityId: match.id },
    });

    res.status(201).json({ match });
  })
);

const patchMatchSchema = z.object({
  title: z.string().trim().min(3).max(120).optional(),
  venue: z.string().trim().min(2).max(120).optional(),
  status: z.enum(['UPCOMING', 'LIVE', 'COMPLETED']).optional(),
  statusText: z.string().max(200).optional(),
});

adminRouter.patch(
  '/matches/:id',
  validateBody(patchMatchSchema),
  asyncHandler(async (req, res) => {
    const match = await prisma.match.update({
      where: { id: String(req.params.id) },
      data: req.body,
    });
    await prisma.auditLog.create({
      data: { userId: req.user!.id, action: 'UPDATE_MATCH', entity: 'Match', entityId: match.id },
    });
    res.json({ match });
  })
);

adminRouter.get(
  '/chat',
  asyncHandler(async (_req, res) => {
    const messages = await prisma.chatMessage.findMany({
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: {
        user: { select: { name: true, email: true } },
        match: { select: { id: true, title: true } },
      },
    });
    res.json({ messages });
  })
);

adminRouter.delete(
  '/chat/:messageId',
  asyncHandler(async (req, res) => {
    const updated = await prisma.chatMessage.update({
      where: { id: String(req.params.messageId) },
      data: { isModerated: true },
    });
    await prisma.auditLog.create({
      data: { userId: req.user!.id, action: 'ADMIN_MODERATE_CHAT', entity: 'ChatMessage', entityId: updated.id },
    });
    res.json({ ok: true, messageId: updated.id });
  })
);

adminRouter.get(
  '/simulators',
  asyncHandler(async (_req, res) => {
    const matches = await prisma.match.findMany({
      where: { isSimulated: true },
      select: { id: true, title: true, status: true, simulatorRunning: true },
    });
    res.json({
      simulators: matches.map((m) => ({
        ...m,
        activeInProcess: matchSimulator.isRunning(m.id),
      })),
    });
  })
);
