import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { Device } from '../models/Device';

const router = Router();

const registerDeviceSchema = z.object({
  fcmToken: z.string().min(1, 'fcmToken requis'),
});

router.post('/', requireAuth, validateBody(registerDeviceSchema), async (req, res) => {
  await Device.findOneAndUpdate(
    { fcmToken: req.body.fcmToken },
    { $set: { userId: req.auth!.userId, fcmToken: req.body.fcmToken } },
    { upsert: true },
  );
  res.status(201).json({ ok: true, serverTime: new Date().toISOString() });
});

router.delete('/:token', requireAuth, async (req, res) => {
  await Device.deleteOne({ userId: req.auth!.userId, fcmToken: req.params.token });
  res.json({ ok: true, serverTime: new Date().toISOString() });
});

export default router;
