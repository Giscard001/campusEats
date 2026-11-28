import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requireRole } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { logAudit } from '../models/AuditLog';
import { Scholarship } from '../models/Scholarship';
import { User } from '../models/User';
import { NotFoundError } from '../utils/errors';
import { normalizeText } from '../utils/normalize';

const router = Router();

// EF-54 : Liste des comptes en attente de validation
router.get('/pending', requireAuth, requireRole('admin'), async (_req, res) => {
  const pendingUsers = await User.find({ status: 'pending', role: 'student' }).sort({ createdAt: 1 }).lean();
  const items = [];

  for (const u of pendingUsers) {
    const candidate = await Scholarship.findOne({
      $or: [
        { matriculeNorm: u.matricule },
        { lastNameNorm: normalizeText(u.lastName), firstNameNorm: normalizeText(u.firstName) },
      ],
    }).lean();

    items.push({
      id: String(u._id),
      lastName: u.lastName,
      firstName: u.firstName,
      matricule: u.matricule,
      ...(u.className ? { className: u.className } : {}),
      ...(candidate
        ? {
            candidate: {
              id: String(candidate._id),
              lastName: candidate.lastName,
              firstName: candidate.firstName,
              matricule: candidate.matricule,
            },
          }
        : {}),
    });
  }

  res.json({ items, serverTime: new Date().toISOString() });
});

const approveSchema = z.object({
  asScholarship: z.boolean(),
});

router.post('/:id/approve', requireAuth, requireRole('admin'), validateBody(approveSchema), async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) throw new NotFoundError('Compte introuvable.');

  user.status = 'active';
  user.eligibility = req.body.asScholarship ? 'scholarship' : 'none';
  await user.save();

  await logAudit({
    actorId: req.auth!.userId,
    action: 'APPROVE_PENDING_ACCOUNT',
    targetType: 'User',
    targetId: String(user._id),
    details: { asScholarship: req.body.asScholarship },
  });

  res.json({
    ...(user as unknown as { toApiJson: () => Record<string, unknown> }).toApiJson(),
    serverTime: new Date().toISOString(),
  });
});

export default router;
