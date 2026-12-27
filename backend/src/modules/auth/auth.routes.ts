import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '../../config/prisma.js';
import { asyncHandler, AppError } from '../../utils/errors.js';
import { requireAuth, signToken } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';

export const authRouter = Router();

const signupSchema = z.object({
  email: z.string().trim().email('Please provide a valid email address').toLowerCase(),
  password: z.string().min(6, 'Password must be at least 6 characters long').max(100),
  name: z.string().trim().min(2, 'Full name must be at least 2 characters').max(80),
});

const loginSchema = z.object({
  email: z.string().trim().email('Please provide a valid email address').toLowerCase(),
  password: z.string().min(1, 'Password is required'),
});

authRouter.post(
  '/signup',
  validateBody(signupSchema),
  asyncHandler(async (req, res) => {
    const { email, password, name } = req.body as z.infer<typeof signupSchema>;

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new AppError(409, 'An account with this email already exists.');
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await prisma.user.create({
      data: {
        email,
        name,
        passwordHash,
        role: 'FAN', // Always default to FAN; ADMIN cannot be self-assigned
      },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        createdAt: true,
      },
    });

    await prisma.auditLog.create({
      data: {
        userId: user.id,
        action: 'USER_SIGNUP',
        entity: 'User',
        entityId: user.id,
      },
    });

    const token = signToken(user);
    res.status(201).json({ token, user });
  })
);

authRouter.post(
  '/login',
  validateBody(loginSchema),
  asyncHandler(async (req, res) => {
    const { email, password } = req.body as z.infer<typeof loginSchema>;

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      throw new AppError(401, 'Invalid email or password.');
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      throw new AppError(401, 'Invalid email or password.');
    }

    const safeUser = {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      createdAt: user.createdAt,
    };

    const token = signToken(safeUser);
    res.json({ token, user: safeUser });
  })
);

authRouter.get(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: { id: true, email: true, name: true, role: true, createdAt: true },
    });
    if (!user) throw new AppError(404, 'User not found');

    const [globalStats, recentPredictions] = await Promise.all([
      prisma.leaderboard.findUnique({
        where: {
          userId_scopeKey_period: {
            userId: user.id,
            scopeKey: 'GLOBAL',
            period: 'OVERALL',
          },
        },
      }),
      prisma.prediction.findMany({
        where: { userId: user.id },
        orderBy: { createdAt: 'desc' },
        take: 15,
        include: { match: { select: { id: true, title: true } } },
      }),
    ]);

    res.json({
      user,
      stats: globalStats ?? {
        totalPoints: 0,
        correctPredictions: 0,
        totalPredictions: 0,
        accuracy: 0,
      },
      recentPredictions,
    });
  })
);
