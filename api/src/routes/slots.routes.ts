import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requireRole } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { logAudit } from '../models/AuditLog';
import { SlotCounter } from '../models/SlotCounter';
import { AppSetting, TimeSlotConfig } from '../models/TimeSlotConfig';
import { getCutoffTime } from '../services/defaults';
import { toApiDate } from '../utils/normalize';

const router = Router();

router.get('/', requireAuth, async (req, res) => {
  const dateStr = typeof req.query.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date)
    ? req.query.date
    : toApiDate(new Date());

  const [slots, counters] = await Promise.all([
    TimeSlotConfig.find({ active: true }).sort({ order: 1 }).lean(),
    SlotCounter.find({ date: dateStr }).lean(),
  ]);

  const counterMap = new Map(counters.map((c) => [c.slotId, c.reservedCount]));

  res.json({
    items: slots.map((s) => ({
      id: s.code,
      label: s.label,
      startTime: s.startTime,
      endTime: s.endTime,
      capacity: s.capacity,
      reservedCount: counterMap.get(s.code) ?? 0,
      active: s.active,
    })),
    serverTime: new Date().toISOString(),
  });
});

router.get('/config', requireAuth, requireRole('admin'), async (_req, res) => {
  const [slots, cutoffTime] = await Promise.all([
    TimeSlotConfig.find().sort({ order: 1 }).lean(),
    getCutoffTime(),
  ]);

  res.json({
    cutoffTime,
    slots: slots.map((s) => ({
      id: s.code,
      label: s.label,
      startTime: s.startTime,
      endTime: s.endTime,
      capacity: s.capacity,
      active: s.active,
    })),
    serverTime: new Date().toISOString(),
  });
});

const updateConfigSchema = z.object({
  cutoffTime: z.string().regex(/^\d{2}:\d{2}$/, 'Format HH:MM requis'),
  slots: z.array(
    z.object({
      id: z.string().min(1),
      capacity: z.coerce.number().int().min(1).max(500),
      active: z.boolean(),
    }),
  ),
});

router.put('/config', requireAuth, requireRole('admin'), validateBody(updateConfigSchema), async (req, res) => {
  await AppSetting.findOneAndUpdate(
    { key: 'cutoffTime' },
    { $set: { value: req.body.cutoffTime } },
    { upsert: true },
  );

  for (const s of req.body.slots) {
    await TimeSlotConfig.updateOne({ code: s.id }, { $set: { capacity: s.capacity, active: s.active } });
  }

  await logAudit({
    actorId: req.auth!.userId,
    action: 'UPDATE_SLOTS_CONFIG',
    targetType: 'TimeSlotConfig',
    details: req.body,
  });

  res.json({ ok: true, serverTime: new Date().toISOString() });
});

export default router;
