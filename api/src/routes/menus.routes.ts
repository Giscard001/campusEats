import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requireRole } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { Dish } from '../models/Dish';
import { Menu } from '../models/Menu';
import { NotFoundError, ValidationError } from '../utils/errors';

const router = Router();

function validateDateParam(raw: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    throw new ValidationError('Format de date invalide (YYYY-MM-DD attendu).', { date: 'Format invalide' });
  }
  return raw;
}

router.get('/:date', requireAuth, async (req, res) => {
  const dateStr = validateDateParam(String(req.params.date));
  const menu = await Menu.findOne({ date: dateStr }).populate('dishes.dishId').lean();

  if (!menu || (!menu.published && req.auth!.role !== 'admin')) {
    res.json({
      id: `menu_${dateStr}`,
      date: dateStr,
      published: false,
      dishes: [],
      serverTime: new Date().toISOString(),
    });
    return;
  }

  const dishes = menu.dishes
    .filter((item) => item.dishId && typeof item.dishId === 'object')
    .map((item) => {
      const d = item.dishId as unknown as { _id: unknown; name: string; description: string; photoUrl?: string };
      return {
        id: String(d._id),
        name: d.name,
        description: d.description ?? '',
        ...(d.photoUrl ? { photoUrl: d.photoUrl } : {}),
        portions: item.portions,
        availablePortions: item.availablePortions,
      };
    });

  res.json({
    id: String(menu._id),
    date: menu.date,
    published: menu.published,
    dishes,
    serverTime: new Date().toISOString(),
  });
});

const saveMenuSchema = z.object({
  dishes: z
    .array(
      z.object({
        dishId: z.string().min(1),
        portions: z.coerce.number().int().min(1),
      }),
    )
    .default([]),
  published: z.boolean().default(true),
});

router.put('/:date', requireAuth, requireRole('admin'), validateBody(saveMenuSchema), async (req, res) => {
  const dateStr = validateDateParam(String(req.params.date));
  const dishIds = req.body.dishes.map((d: { dishId: string }) => d.dishId);
  const existingDishes = await Dish.find({ _id: { $in: dishIds } }).select('_id').lean();
  if (existingDishes.length !== new Set(dishIds).size) {
    throw new NotFoundError('Un ou plusieurs plats sont introuvables.');
  }

  const menuDishes = req.body.dishes.map((d: { dishId: string; portions: number }) => ({
    dishId: d.dishId,
    portions: d.portions,
    availablePortions: d.portions,
  }));

  const menu = await Menu.findOneAndUpdate(
    { date: dateStr },
    { $set: { date: dateStr, published: req.body.published, dishes: menuDishes } },
    { upsert: true, new: true },
  );

  res.json({
    id: String(menu._id),
    date: menu.date,
    published: menu.published,
    serverTime: new Date().toISOString(),
  });
});

export default router;
