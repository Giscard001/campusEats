import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { getEnv } from '../config/env';
import { User, UserRole } from '../models/User';
import { ForbiddenError, UnauthorizedError } from '../utils/errors';

export interface AuthContext {
  userId: string;
  role: UserRole;
  matricule: string;
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}

export async function requireAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    throw new UnauthorizedError('Authentification requise.');
  }

  const token = header.slice('Bearer '.length).trim();
  if (!token) {
    throw new UnauthorizedError('Jeton manquant.');
  }

  let payload: { sub?: string; role?: UserRole };
  try {
    payload = jwt.verify(token, getEnv().JWT_ACCESS_SECRET) as { sub?: string; role?: UserRole };
  } catch {
    throw new UnauthorizedError('Votre session a expiré. Veuillez vous reconnecter.');
  }

  if (!payload.sub) {
    throw new UnauthorizedError('Jeton invalide.');
  }

  const user = await User.findById(payload.sub).select('role status matricule').lean();
  if (!user || user.status === 'suspended') {
    throw new UnauthorizedError('Compte introuvable ou suspendu.');
  }

  req.auth = {
    userId: String(user._id),
    role: user.role,
    matricule: user.matricule,
  };
  next();
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.auth) {
      throw new UnauthorizedError('Authentification requise.');
    }
    if (!allowedRoles.includes(req.auth.role)) {
      throw new ForbiddenError("Vous n'avez pas l'autorisation d'effectuer cette action.");
    }
    next();
  };
}
