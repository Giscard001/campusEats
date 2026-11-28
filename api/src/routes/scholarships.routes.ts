import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { requireAuth, requireRole } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { logAudit } from '../models/AuditLog';
import { Scholarship } from '../models/Scholarship';
import { ConflictError, NotFoundError } from '../utils/errors';
import { normalizeMatricule, normalizeText } from '../utils/normalize';

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 2 * 1024 * 1024 } });

// Public / Auth check pour l'étape 2 de l'inscription (EF-02)
const checkSchema = z.object({
  matricule: z.string().trim().min(1),
  lastName: z.string().trim().min(1),
});

router.post('/check', validateBody(checkSchema), async (req, res) => {
  const matriculeNorm = normalizeMatricule(req.body.matricule);
  const lastNameNorm = normalizeText(req.body.lastName);

  const match = await Scholarship.findOne({ matriculeNorm, lastNameNorm }).lean();
  res.json({
    found: Boolean(match),
    isScholarship: Boolean(match),
    serverTime: new Date().toISOString(),
  });
});

// Liste paginée (Admin)
router.get('/', requireAuth, requireRole('admin'), async (req, res) => {
  const page = Math.max(Number(req.query.page) || 1, 1);
  const limit = Math.min(Math.max(Number(req.query.limit) || 20, 1), 50);
  const skip = (page - 1) * limit;

  const filter: Record<string, unknown> = {};
  if (typeof req.query.q === 'string' && req.query.q.trim()) {
    const q = req.query.q.trim();
    filter.$or = [
      { matricule: { $regex: q, $options: 'i' } },
      { lastName: { $regex: q, $options: 'i' } },
      { firstName: { $regex: q, $options: 'i' } },
    ];
  }

  const [items, total] = await Promise.all([
    Scholarship.find(filter).sort({ lastName: 1, firstName: 1 }).skip(skip).limit(limit).lean(),
    Scholarship.countDocuments(filter),
  ]);

  res.json({
    items: items.map((s) => ({
      id: String(s._id),
      lastName: s.lastName,
      firstName: s.firstName,
      matricule: s.matricule,
      ...(s.className ? { className: s.className } : {}),
    })),
    page,
    limit,
    total,
    serverTime: new Date().toISOString(),
  });
});

const addScholarSchema = z.object({
  lastName: z.string().trim().min(1, 'Nom requis'),
  firstName: z.string().trim().min(1, 'Prénom requis'),
  matricule: z.string().trim().min(4, 'Matricule requis (4 caractères min)'),
  className: z.string().trim().optional(),
});

router.post('/', requireAuth, requireRole('admin'), validateBody(addScholarSchema), async (req, res) => {
  const matricule = normalizeMatricule(req.body.matricule);
  const exists = await Scholarship.findOne({ matriculeNorm: matricule }).lean();
  if (exists) {
    throw new ConflictError('SCHOLAR_EXISTS', 'Ce matricule est déjà dans la liste des boursiers.');
  }

  const scholar = await Scholarship.create({
    lastName: req.body.lastName,
    firstName: req.body.firstName,
    matricule,
    className: req.body.className,
    lastNameNorm: normalizeText(req.body.lastName),
    firstNameNorm: normalizeText(req.body.firstName),
    matriculeNorm: matricule,
  });

  res.status(201).json({
    id: String(scholar._id),
    lastName: scholar.lastName,
    firstName: scholar.firstName,
    matricule: scholar.matricule,
    serverTime: new Date().toISOString(),
  });
});

router.delete('/:id', requireAuth, requireRole('admin'), async (req, res) => {
  const deleted = await Scholarship.findByIdAndDelete(req.params.id);
  if (!deleted) throw new NotFoundError('Boursier introuvable.');
  res.json({ ok: true, serverTime: new Date().toISOString() });
});

// EF-53 : Import CSV (colonnes: nom,prenom,matricule[,classe])
router.post('/import', requireAuth, requireRole('admin'), upload.single('file'), async (req, res) => {
  const content = req.file?.buffer.toString('utf8') ?? '';
  const lines = content.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

  let added = 0;
  let duplicates = 0;
  const errors: Array<{ line: number; message: string }> = [];

  for (let idx = 0; idx < lines.length; idx++) {
    const lineNum = idx + 1;
    const raw = lines[idx];
    const sep = raw.includes(';') ? ';' : ',';
    const cols = raw.split(sep).map((c) => c.trim());

    // Ignorer l'en-tête éventuel
    if (lineNum === 1 && normalizeText(cols[0] ?? '') === 'nom') {
      continue;
    }

    if (cols.length < 3 || !cols[0] || !cols[1] || !cols[2]) {
      errors.push({ line: lineNum, message: 'Colonnes manquantes (nom, prénom, matricule requis).' });
      continue;
    }

    const [lastName, firstName, rawMatricule, className] = cols;
    const matricule = normalizeMatricule(rawMatricule);
    if (matricule.length < 4) {
      errors.push({ line: lineNum, message: `Matricule invalide: ${rawMatricule}` });
      continue;
    }

    const exists = await Scholarship.findOne({ matriculeNorm: matricule }).lean();
    if (exists) {
      duplicates++;
      continue;
    }

    await Scholarship.create({
      lastName,
      firstName,
      matricule,
      className,
      lastNameNorm: normalizeText(lastName),
      firstNameNorm: normalizeText(firstName),
      matriculeNorm: matricule,
    });
    added++;
  }

  await logAudit({
    actorId: req.auth!.userId,
    action: 'IMPORT_SCHOLARSHIPS',
    targetType: 'Scholarship',
    details: { added, duplicates, errorCount: errors.length },
  });

  res.json({ added, duplicates, errors, serverTime: new Date().toISOString() });
});

export default router;
