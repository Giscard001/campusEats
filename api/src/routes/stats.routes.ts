import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth';
import { Order } from '../models/Order';
import { TimeSlotConfig } from '../models/TimeSlotConfig';
import { User } from '../models/User';
import { toApiDate } from '../utils/normalize';

const router = Router();

// EF-59 : Statistiques par période (Admin)
router.get('/', requireAuth, requireRole('admin'), async (req, res) => {
  const now = new Date();
  const to = typeof req.query.to === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.to)
    ? req.query.to
    : toApiDate(now);
  const fromDefault = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000);
  const from = typeof req.query.from === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.from)
    ? req.query.from
    : toApiDate(fromDefault);

  const [orders, slots, scholarshipCount, subscribedCount, expiringUsers] = await Promise.all([
    Order.find({ date: { $gte: from, $lte: to }, status: { $ne: 'cancelled' } }).lean(),
    TimeSlotConfig.find({ active: true }).sort({ order: 1 }).lean(),
    User.countDocuments({ role: 'student', eligibility: 'scholarship', status: 'active' }),
    User.countDocuments({ role: 'student', eligibility: 'subscribed', subscriptionEnd: { $gt: now } }),
    User.find({
      role: 'student',
      eligibility: 'subscribed',
      subscriptionEnd: { $gt: now, $lte: new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000) },
    })
      .select('firstName lastName subscriptionEnd')
      .limit(20)
      .lean(),
  ]);

  const byDay = new Map<string, number>();
  const byDish = new Map<string, number>();
  const bySlot = new Map<string, number>();

  for (const o of orders) {
    byDay.set(o.date, (byDay.get(o.date) ?? 0) + 1);
    byDish.set(o.dishName, (byDish.get(o.dishName) ?? 0) + 1);
    bySlot.set(o.slotId, (bySlot.get(o.slotId) ?? 0) + 1);
  }

  const dayCount = Math.max(byDay.size, 1);

  res.json({
    mealsPerDay: Array.from(byDay.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, count]) => ({ date, count })),
    popularDishes: Array.from(byDish.entries())
      .sort(([, a], [, b]) => b - a)
      .slice(0, 10)
      .map(([name, count]) => ({ name, count })),
    scholarshipCount,
    subscribedCount,
    slotFill: slots.map((s) => {
      const totalInSlot = bySlot.get(s.code) ?? 0;
      const rate = s.capacity > 0 ? Math.min(totalInSlot / (s.capacity * dayCount), 1) : 0;
      return { label: s.label, rate };
    }),
    expiring: expiringUsers.map((u) => ({
      name: `${u.firstName} ${u.lastName}`,
      endsAt: u.subscriptionEnd?.toISOString() ?? now.toISOString(),
    })),
    serverTime: now.toISOString(),
  });
});

export default router;
