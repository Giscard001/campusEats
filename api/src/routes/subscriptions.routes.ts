import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requireRole } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { logAudit } from '../models/AuditLog';
import { Subscription } from '../models/Subscription';
import { User } from '../models/User';
import { ConflictError, NotFoundError } from '../utils/errors';
import { addCalendarMonths, normalizeMatricule } from '../utils/normalize';
import { verifyIdentityQr } from '../utils/qr';

const router = Router();

const recordSubSchema = z.object({
  matricule: z.string().trim().optional(),
  identityQr: z.string().trim().optional(),
  months: z.coerce.number().int().min(1, 'Minimum 1 mois').max(10, 'Maximum 10 mois'),
});

// EF-45 / RM-10 / CA-6 : Enregistrement d'abonnement (Personnel & Admin)
router.post('/', requireAuth, requireRole('staff', 'admin'), validateBody(recordSubSchema), async (req, res) => {
  const { matricule, identityQr, months } = req.body as z.infer<typeof recordSubSchema>;

  let user = null;
  if (identityQr) {
    const verified = verifyIdentityQr(identityQr);
    if (verified) {
      user = await User.findById(verified.userId);
    }
  }
  if (!user && matricule) {
    user = await User.findOne({ matricule: normalizeMatricule(matricule), role: 'student' });
  }
  if (!user) {
    throw new NotFoundError('Élève introuvable.');
  }
  if (user.eligibility === 'scholarship') {
    throw new ConflictError('SCHOLARSHIP_USER', 'Un élève boursier ne peut pas être abonné.');
  }

  const now = new Date();
  const previousEnd = user.subscriptionEnd;
  const baseDate = previousEnd && previousEnd.getTime() > now.getTime() ? previousEnd : now;
  const newEnd = addCalendarMonths(baseDate, months);

  user.eligibility = 'subscribed';
  user.subscriptionEnd = newEnd;
  await user.save();

  const record = await Subscription.create({
    userId: user._id,
    monthsAdded: months,
    previousEnd,
    newEnd,
    recordedBy: req.auth!.userId,
    isCorrection: false,
  });

  await logAudit({
    actorId: req.auth!.userId,
    action: 'RECORD_SUBSCRIPTION',
    targetType: 'User',
    targetId: String(user._id),
    details: { months, newEnd: newEnd.toISOString() },
  });

  res.status(201).json({
    id: String(record._id),
    user: (user as unknown as { toApiJson: () => Record<string, unknown> }).toApiJson(),
    monthsAdded: months,
    newEnd: newEnd.toISOString(),
    serverTime: new Date().toISOString(),
  });
});

// RM-10 : Correction d'abonnement (Admin uniquement avec motif obligatoire)
const correctSubSchema = z.object({
  userId: z.string().min(1),
  monthsDelta: z.coerce.number().int().refine((v) => v !== 0, 'Variation non nulle requise'),
  reason: z.string().trim().min(5, 'Un motif détaillé est obligatoire'),
});

router.post('/correct', requireAuth, requireRole('admin'), validateBody(correctSubSchema), async (req, res) => {
  const { userId, monthsDelta, reason } = req.body as z.infer<typeof correctSubSchema>;
  const user = await User.findById(userId);
  if (!user) throw new NotFoundError('Utilisateur introuvable.');
  if (user.eligibility === 'scholarship') {
    throw new ConflictError('SCHOLARSHIP_USER', 'Un élève boursier ne peut pas avoir d\'abonnement.');
  }

  const now = new Date();
  const previousEnd = user.subscriptionEnd;
  const baseDate = previousEnd && previousEnd.getTime() > now.getTime() ? previousEnd : now;
  const newEnd = addCalendarMonths(baseDate, monthsDelta);

  user.eligibility = newEnd.getTime() > now.getTime() ? 'subscribed' : 'none';
  user.subscriptionEnd = newEnd;
  await user.save();

  const record = await Subscription.create({
    userId: user._id,
    monthsAdded: monthsDelta,
    previousEnd,
    newEnd,
    recordedBy: req.auth!.userId,
    reason,
    isCorrection: true,
  });

  await logAudit({
    actorId: req.auth!.userId,
    action: 'CORRECT_SUBSCRIPTION',
    targetType: 'User',
    targetId: String(user._id),
    details: { monthsDelta, reason, newEnd: newEnd.toISOString() },
  });

  res.json({
    id: String(record._id),
    user: (user as unknown as { toApiJson: () => Record<string, unknown> }).toApiJson(),
    newEnd: newEnd.toISOString(),
    serverTime: new Date().toISOString(),
  });
});

// Historique d'abonnement de l'élève connecté (EF-06 / RM-14)
router.get('/my', requireAuth, async (req, res) => {
  const history = await Subscription.find({ userId: req.auth!.userId })
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();

  res.json({
    items: history.map((h) => ({
      id: String(h._id),
      monthsAdded: h.monthsAdded,
      newEnd: h.newEnd.toISOString(),
      isCorrection: h.isCorrection,
      ...(h.reason ? { reason: h.reason } : {}),
      createdAt: h.createdAt.toISOString(),
    })),
    serverTime: new Date().toISOString(),
  });
});

export default router;
