import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { getEnv } from '../config/env';
import { requireAuth } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { Scholarship } from '../models/Scholarship';
import { Session } from '../models/Session';
import { User } from '../models/User';
import { ConflictError, UnauthorizedError } from '../utils/errors';
import { normalizeMatricule, normalizeText } from '../utils/normalize';
import { signIdentityQr } from '../utils/qr';

const router = Router();

const authLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => getEnv().NODE_ENV === 'test',
  message: { code: 'RATE_LIMITED', message: 'Trop de tentatives. Réessayez dans une minute.' },
});

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

async function issueSessionTokens(userId: string, role: string, matricule: string) {
  const env = getEnv();
  const accessToken = jwt.sign({ sub: userId, role, matricule }, env.JWT_ACCESS_SECRET, { expiresIn: '15m' });
  const refreshToken = crypto.randomBytes(40).toString('hex');
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

  await Session.create({
    userId,
    tokenHash: hashToken(refreshToken),
    expiresAt,
  });

  return { accessToken, refreshToken };
}

const loginSchema = z.object({
  matricule: z.string().trim().min(1, 'Le matricule est requis'),
  password: z.string().min(1, 'Le mot de passe est requis'),
});

router.post('/login', authLimiter, validateBody(loginSchema), async (req, res) => {
  const matricule = normalizeMatricule(req.body.matricule);
  const user = await User.findOne({ matricule });
  if (!user) {
    throw new UnauthorizedError('Matricule ou mot de passe incorrect.');
  }

  const ok = await bcrypt.compare(req.body.password, user.passwordHash);
  if (!ok) {
    throw new UnauthorizedError('Matricule ou mot de passe incorrect.');
  }

  if (user.status === 'suspended') {
    throw new UnauthorizedError('Votre compte est suspendu.');
  }

  const tokens = await issueSessionTokens(String(user._id), user.role, user.matricule);
  res.json({
    user: (user as unknown as { toApiJson: () => Record<string, unknown> }).toApiJson(),
    ...tokens,
    serverTime: new Date().toISOString(),
  });
});

const registerSchema = z.object({
  matricule: z.string().trim().min(4, 'Matricule invalide (4 caractères minimum)'),
  firstName: z.string().trim().min(1, 'Le prénom est requis'),
  lastName: z.string().trim().min(1, 'Le nom est requis'),
  password: z.string().min(8, 'Au moins 8 caractères requis'),
  className: z.string().trim().optional(),
  isScholarship: z.boolean().default(false),
});

router.post('/register', authLimiter, validateBody(registerSchema), async (req, res) => {
  const matricule = normalizeMatricule(req.body.matricule);
  const existing = await User.findOne({ matricule }).lean();
  if (existing) {
    throw new ConflictError('MATRICULE_EXISTS', 'Un compte existe déjà avec ce matricule.');
  }

  let status: 'active' | 'pending' = 'active';
  let eligibility: 'scholarship' | 'none' = 'none';

  if (req.body.isScholarship) {
    const lnNorm = normalizeText(req.body.lastName);
    const fnNorm = normalizeText(req.body.firstName);
    const byMatricule = await Scholarship.findOne({ matriculeNorm: matricule }).lean();

    if (byMatricule) {
      if (byMatricule.lastNameNorm === lnNorm && byMatricule.firstNameNorm === fnNorm) {
        eligibility = 'scholarship';
        status = 'active';
      } else {
        // RM-11 / RM-12 : matricule trouvé mais nom différent -> ambigu -> pending
        status = 'pending';
        eligibility = 'none';
      }
    } else {
      const homonyms = await Scholarship.find({ lastNameNorm: lnNorm, firstNameNorm: fnNorm }).limit(2).lean();
      if (homonyms.length > 0) {
        // RM-12 : homonyme -> pending
        status = 'pending';
        eligibility = 'none';
      } else {
        // RM-12 : not_found -> inscrit comme non boursier
        status = 'active';
        eligibility = 'none';
      }
    }
  }

  const passwordHash = await bcrypt.hash(req.body.password, 10);
  const user = await User.create({
    firstName: req.body.firstName,
    lastName: req.body.lastName,
    matricule,
    role: 'student',
    status,
    eligibility,
    className: req.body.className,
    passwordHash,
  });

  user.identityQr = signIdentityQr(String(user._id), user.matricule);
  await user.save();

  const tokens = await issueSessionTokens(String(user._id), user.role, user.matricule);
  res.status(201).json({
    user: (user as unknown as { toApiJson: () => Record<string, unknown> }).toApiJson(),
    ...tokens,
    serverTime: new Date().toISOString(),
  });
});

const refreshSchema = z.object({
  refreshToken: z.string().min(1, 'refreshToken requis'),
});

router.post('/refresh', authLimiter, validateBody(refreshSchema), async (req, res) => {
  const tokenHash = hashToken(req.body.refreshToken);
  const session = await Session.findOneAndUpdate(
    {
      tokenHash,
      revokedAt: { $exists: false },
      expiresAt: { $gt: new Date() },
    },
    { $set: { revokedAt: new Date() } },
    { new: false },
  );

  if (!session) {
    throw new UnauthorizedError('Session invalide ou expirée.');
  }

  const user = await User.findById(session.userId);
  if (!user || user.status === 'suspended') {
    throw new UnauthorizedError('Compte introuvable ou suspendu.');
  }

  const tokens = await issueSessionTokens(String(user._id), user.role, user.matricule);
  res.json({
    ...tokens,
    serverTime: new Date().toISOString(),
  });
});

router.post('/logout', requireAuth, async (req, res) => {
  await Session.updateMany(
    { userId: req.auth!.userId, revokedAt: { $exists: false } },
    { $set: { revokedAt: new Date() } },
  );
  res.json({ ok: true, serverTime: new Date().toISOString() });
});

router.get('/me', requireAuth, async (req, res) => {
  const user = await User.findById(req.auth!.userId);
  if (!user) {
    throw new UnauthorizedError('Utilisateur introuvable.');
  }
  res.json({
    ...(user as unknown as { toApiJson: () => Record<string, unknown> }).toApiJson(),
    serverTime: new Date().toISOString(),
  });
});

router.get('/identity-qr', requireAuth, async (req, res) => {
  const user = await User.findById(req.auth!.userId);
  if (!user) {
    throw new UnauthorizedError('Utilisateur introuvable.');
  }
  if (!user.identityQr) {
    user.identityQr = signIdentityQr(String(user._id), user.matricule);
    await user.save();
  }
  res.json({
    identityQr: user.identityQr,
    matricule: user.matricule,
    serverTime: new Date().toISOString(),
  });
});

export default router;
