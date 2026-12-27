import type { Request, Response, NextFunction } from 'express';
import { redisManager } from '../config/redis.js';
import { AppError } from '../utils/errors.js';

interface WindowEntry {
  timestamps: number[];
}

const memoryBuckets = new Map<string, WindowEntry>();

export function createRateLimiter(options: {
  keyPrefix: string;
  maxRequests: number;
  windowMs: number;
  keyFn?: (req: Request) => string;
  message?: string;
}) {
  const { keyPrefix, maxRequests, windowMs, keyFn, message } = options;

  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const id = keyFn ? keyFn(req) : (req.user?.id ?? req.ip ?? 'anon');
    const key = `rl:${keyPrefix}:${id}`;
    const now = Date.now();
    const cutoff = now - windowMs;

    try {
      if (redisManager.isConnected && redisManager.client) {
        const multi = redisManager.client.multi();
        multi.zremrangebyscore(key, 0, cutoff);
        multi.zadd(key, now, `${now}-${Math.random().toString(36).slice(2, 8)}`);
        multi.zcard(key);
        multi.pexpire(key, windowMs);
        const results = await multi.exec();
        const count = Number(results?.[2]?.[1] ?? 0);

        res.setHeader('X-RateLimit-Limit', String(maxRequests));
        res.setHeader('X-RateLimit-Remaining', String(Math.max(0, maxRequests - count)));

        if (count > maxRequests) {
          next(new AppError(429, message ?? 'Rate limit exceeded. Please slow down and try again.'));
          return;
        }
        next();
        return;
      }
    } catch {
      // Fall back to in-memory limiter if Redis hiccups
    }

    const entry = memoryBuckets.get(key) ?? { timestamps: [] };
    entry.timestamps = entry.timestamps.filter((t) => t > cutoff);
    if (entry.timestamps.length >= maxRequests) {
      res.setHeader('X-RateLimit-Limit', String(maxRequests));
      res.setHeader('X-RateLimit-Remaining', '0');
      next(new AppError(429, message ?? 'Rate limit exceeded. Please slow down and try again.'));
      return;
    }
    entry.timestamps.push(now);
    memoryBuckets.set(key, entry);
    res.setHeader('X-RateLimit-Limit', String(maxRequests));
    res.setHeader('X-RateLimit-Remaining', String(Math.max(0, maxRequests - entry.timestamps.length)));
    next();
  };
}

export const chatRateLimiter = createRateLimiter({
  keyPrefix: 'chat',
  maxRequests: 5,
  windowMs: 10_000,
  keyFn: (req) => `${req.params.id ?? 'global'}:${req.user?.id ?? req.ip ?? 'anon'}`,
  message: 'Too many messages. Maximum 5 messages per 10 seconds allowed.',
});

export const apiRateLimiter = createRateLimiter({
  keyPrefix: 'api',
  maxRequests: 300,
  windowMs: 60_000,
});
