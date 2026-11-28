import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requireRole } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { logAudit } from '../models/AuditLog';
import { User } from '../models/User';
import { ConflictError, NotFoundError } from '../utils/errors';
import { normalizeMatricule } from '../utils/normalize';
import { signIdentityQr } from '../utils/qr';

const router = Router();

// EF-55 : Consulter les utilisateurs (Admin)
router.get('/', requireAuth, requireRole('admin'), async (req, res) => {
  const page = Math.max(Number(req.query.page) || 1, 1);
  const limit = Math.min(Math.max(Number(req.query.limit) || 20, 1), 50);
  const skip = (page - 1) * limit;

  const filter: Record<string, unknown> = {};
  const f = typeof req.query.filter === 'string' ? req.query.filter : 'all';
  if (f === 'student') filter.role = 'student';
  else if (f === 'staff') filter.role = 'staff';
  else if (f === 'admin') filter.role = 'admin';
  else if (f === 'scholarship') filter.eligibility = 'scholarship';
  else if (f === 'subscribed') filter.eligibility = 'subscribed';

  if (typeof req.query.q === 'string' && req.query.q.trim()) {
    const q = req.query.q.trim();
    filter.$or = [
      { matricule: { $regex: q, $options: 'i' } },
      { firstName: { $regex: q, $options: 'i' } },
      { lastName: { $regex: q, $options: 'i' } },
    ];
  }

  const [items, total] = await Promise.all([
    User.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    User.countDocuments(filter),
  ]);

  res.json({
    items: items.map((u) => (u as unknown as { toApiJson: () => Record<string, unknown> }).toApiJson()),
    page,
    limit,
    total,
    serverTime: new Date().toISOString(),
  });
});

// Recherche d'un élève par matricule (Personnel ou Admin pour l'enregistrement d'abonnement)
router.get('/by-matricule/:matricule', requireAuth, requireRole('staff', 'admin'), async (req, res) => {
  const matricule = normalizeMatricule(String(req.params.matricule));
  const user = await User.findOne({ matricule, role: 'student' });
  if (!user) throw new NotFoundError('Élève introuvable.');

  res.json({
    id: String(user._id),
    firstName: user.firstName,
    lastName: user.lastName,
    matricule: user.matricule,
    className: user.className,
    status: user.status,
    eligibility: user.eligibility,
    ...(user.subscriptionEnd ? { subscriptionEnd: user.subscriptionEnd.toISOString() } : {}),
    serverTime: new Date().toISOString(),
  });
});

router.get('/:id', requireAuth, requireRole('admin'), async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) throw new NotFoundError('Utilisateur introuvable.');
  res.json({
    ...(user as unknown as { toApiJson: () => Record<string, unknown> }).toApiJson(),
    serverTime: new Date().toISOString(),
  });
});

// EF-56 / RM-18 : Créer un compte personnel (Admin uniquement)
const createStaffSchema = z.object({
  firstName: z.string().trim().min(1, 'Prénom requis'),
  lastName: z.string().trim().min(1, 'Nom requis'),
  matricule: z.string().trim().min(4, 'Matricule requis (4 caractères min)'),
  password: z.string().min(8, 'Au moins 8 caractères requis'),
});

router.post('/staff', requireAuth, requireRole('admin'), validateBody(createStaffSchema), async (req, res) => {
  const matricule = normalizeMatricule(req.body.matricule);
  const existing = await User.findOne({ matricule }).lean();
  if (existing) {
    throw new ConflictError('MATRICULE_EXISTS', 'Un compte existe déjà avec ce matricule.');
  }

  const passwordHash = await bcrypt.hash(req.body.password, 10);
  const staff = await User.create({
    firstName: req.body.firstName,
    lastName: req.body.lastName,
    matricule,
    role: 'staff',
    status: 'active',
    eligibility: 'none',
    passwordHash,
  });

  staff.identityQr = signIdentityQr(String(staff._id), staff.matricule);
  await staff.save();

  await logAudit({
    actorId: req.auth!.userId,
    action: 'CREATE_STAFF_ACCOUNT',
    targetType: 'User',
    targetId: String(staff._id),
    details: { matricule },
  });

  res.status(201).json({
    ...(staff as unknown as { toApiJson: () => Record<string, unknown> }).toApiJson(),
    serverTime: new Date().toISOString(),
  });
});

export default router;
