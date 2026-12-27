import type { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { AppError } from '../utils/errors.js';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: 'FAN' | 'ADMIN';
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export function signToken(user: AuthUser): string {
  return jwt.sign(
    {
      sub: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
    },
    env.JWT_SECRET,
    { expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'] }
  );
}

export function verifyToken(token: string): AuthUser {
  const decoded = jwt.verify(token, env.JWT_SECRET) as jwt.JwtPayload;
  if (!decoded.sub || !decoded.email || !decoded.role) {
    throw new AppError(401, 'Invalid authentication token');
  }
  return {
    id: String(decoded.sub),
    email: String(decoded.email),
    name: String(decoded.name ?? decoded.email),
    role: decoded.role === 'ADMIN' ? 'ADMIN' : 'FAN',
  };
}

function extractBearer(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header) return null;
  const parts = header.split(' ');
  if (parts.length !== 2 || parts[0].toLowerCase() !== 'bearer') return null;
  return parts[1].trim() || null;
}

export function optionalAuth(req: Request, _res: Response, next: NextFunction): void {
  const token = extractBearer(req);
  if (token) {
    try {
      req.user = verifyToken(token);
    } catch {
      req.user = undefined;
    }
  }
  next();
}

export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  const token = extractBearer(req);
  if (!token) {
    next(new AppError(401, 'Authentication required. Provide a valid Bearer token.'));
    return;
  }
  try {
    req.user = verifyToken(token);
    next();
  } catch {
    next(new AppError(401, 'Invalid or expired authentication token.'));
  }
}

export function requireRole(...roles: Array<'FAN' | 'ADMIN'>) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError(401, 'Authentication required.'));
      return;
    }
    if (!roles.includes(req.user.role)) {
      next(new AppError(403, 'Forbidden: insufficient permissions for this action.'));
      return;
    }
    next();
  };
}
