import fs from 'fs';
import path from 'path';
import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { requireAuth, requireRole } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { Dish } from '../models/Dish';
import { NotFoundError } from '../utils/errors';

const router = Router();

const uploadsDir = path.resolve(process.cwd(), 'uploads', 'dishes');
fs.mkdirSync(uploadsDir, { recursive: true });

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, uploadsDir),
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname) || '.jpg';
      cb(null, `${req.params.id}-${Date.now()}${ext}`);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
});

const dishSchema = z.object({
  name: z.string().trim().min(2, 'Le nom du plat est requis (2 caractères min)'),
  description: z.string().trim().default(''),
});

router.get('/', requireAuth, async (req, res) => {
  const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 50);
  const dishes = await Dish.find().sort({ createdAt: -1 }).limit(limit).lean();
  res.json({
    items: dishes.map((d) => ({
      id: String(d._id),
      name: d.name,
      description: d.description,
      ...(d.photoUrl ? { photoUrl: d.photoUrl } : {}),
    })),
    serverTime: new Date().toISOString(),
  });
});

router.post('/', requireAuth, requireRole('admin'), validateBody(dishSchema), async (req, res) => {
  const dish = await Dish.create(req.body);
  res.status(201).json({
    id: String(dish._id),
    name: dish.name,
    description: dish.description,
    ...(dish.photoUrl ? { photoUrl: dish.photoUrl } : {}),
    serverTime: new Date().toISOString(),
  });
});

router.put('/:id', requireAuth, requireRole('admin'), validateBody(dishSchema), async (req, res) => {
  const dish = await Dish.findByIdAndUpdate(req.params.id, { $set: req.body }, { new: true });
  if (!dish) throw new NotFoundError('Plat introuvable.');
  res.json({
    id: String(dish._id),
    name: dish.name,
    description: dish.description,
    ...(dish.photoUrl ? { photoUrl: dish.photoUrl } : {}),
    serverTime: new Date().toISOString(),
  });
});

router.post('/:id/photo', requireAuth, requireRole('admin'), upload.single('photo'), async (req, res) => {
  const dish = await Dish.findById(req.params.id);
  if (!dish) throw new NotFoundError('Plat introuvable.');
  if (req.file) {
    dish.photoUrl = `/uploads/dishes/${req.file.filename}`;
    await dish.save();
  }
  res.json({
    id: String(dish._id),
    name: dish.name,
    description: dish.description,
    ...(dish.photoUrl ? { photoUrl: dish.photoUrl } : {}),
    serverTime: new Date().toISOString(),
  });
});

router.delete('/:id', requireAuth, requireRole('admin'), async (req, res) => {
  const deleted = await Dish.findByIdAndDelete(req.params.id);
  if (!deleted) throw new NotFoundError('Plat introuvable.');
  res.json({ ok: true, serverTime: new Date().toISOString() });
});

export default router;
