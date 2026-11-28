import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { requireAuth, requireRole } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { Menu } from '../models/Menu';
import { Order, OrderStatus } from '../models/Order';
import { SlotCounter } from '../models/SlotCounter';
import { TimeSlotConfig } from '../models/TimeSlotConfig';
import { User } from '../models/User';
import { getCutoffTime } from '../services/defaults';
import { sendOrderReadyPush } from '../services/push';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../utils/errors';
import { isPastCutoff, toApiDate } from '../utils/normalize';
import { signOrderQr, verifyOrderQr } from '../utils/qr';

const router = Router();

function isUserEligible(user: {
  role: string;
  status: string;
  eligibility: string;
  subscriptionEnd?: Date;
}): boolean {
  if (user.status !== 'active') return false;
  if (user.eligibility === 'scholarship') return true;
  if (user.eligibility === 'subscribed' && user.subscriptionEnd) {
    return user.subscriptionEnd.getTime() > Date.now();
  }
  return false;
}

const placeOrderSchema = z.object({
  dishId: z.string().min(1, 'Plat requis'),
  slotId: z.string().min(1, 'Créneau requis'),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date invalide (YYYY-MM-DD)'),
});

// RM-01..RM-08 : Création atomique de commande
router.post('/', requireAuth, requireRole('student'), validateBody(placeOrderSchema), async (req, res) => {
  const { dishId, slotId, date } = req.body as z.infer<typeof placeOrderSchema>;
  const user = await User.findById(req.auth!.userId);
  if (!user) throw new NotFoundError('Utilisateur introuvable.');

  if (user.status === 'pending') {
    throw new ForbiddenError('Votre compte est en attente de validation.');
  }
  if (!isUserEligible(user)) {
    throw new ConflictError('NOT_ELIGIBLE', "Vous n'êtes pas éligible (aucun abonnement actif ou bourse).");
  }

  const cutoffTime = await getCutoffTime();
  if (isPastCutoff(date, cutoffTime)) {
    throw new ConflictError('ORDER_CLOSED', `Les commandes sont closes après ${cutoffTime} pour cette date.`);
  }

  // Vérifier unicité avant les décréments atomiques
  const existing = await Order.findOne({ userId: user._id, date, status: { $ne: 'cancelled' } }).lean();
  if (existing) {
    throw new ConflictError('ALREADY_ORDERED', 'Vous avez déjà une commande active pour cette date.');
  }

  const slotConfig = await TimeSlotConfig.findOne({ code: slotId, active: true }).lean();
  if (!slotConfig) {
    throw new NotFoundError('Créneau introuvable ou inactif.');
  }

  if (!mongoose.Types.ObjectId.isValid(dishId)) {
    throw new ValidationError('Plat invalide.', { dishId: 'Plat introuvable' });
  }

  // 1. Décrément atomique de la portion du plat sur le menu publié
  const updatedMenu = await Menu.findOneAndUpdate(
    {
      date,
      published: true,
      dishes: { $elemMatch: { dishId: new mongoose.Types.ObjectId(dishId), availablePortions: { $gt: 0 } } },
    },
    { $inc: { 'dishes.$.availablePortions': -1 } },
    { new: true },
  ).populate('dishes.dishId');

  if (!updatedMenu) {
    const menuExists = await Menu.findOne({ date, published: true }).lean();
    if (!menuExists) {
      throw new ConflictError('MENU_UNAVAILABLE', 'Aucun menu publié pour cette date.');
    }
    throw new ConflictError('NO_PORTIONS', 'Plus de portions disponibles pour ce plat.');
  }

  const matchedItem = updatedMenu.dishes.find((d) => {
    const id = typeof d.dishId === 'object' && '_id' in d.dishId ? String((d.dishId as { _id: unknown })._id) : String(d.dishId);
    return id === dishId;
  });
  const dishName =
    matchedItem && typeof matchedItem.dishId === 'object' && 'name' in matchedItem.dishId
      ? String((matchedItem.dishId as { name: string }).name)
      : 'Repas du jour';

  // 2. Incrément atomique du compteur de créneau sous contrainte de capacité (RM-04)
  await SlotCounter.findOneAndUpdate(
    { date, slotId },
    { $setOnInsert: { date, slotId, reservedCount: 0 } },
    { upsert: true },
  );

  const counter = await SlotCounter.findOneAndUpdate(
    { date, slotId, reservedCount: { $lt: slotConfig.capacity } },
    { $inc: { reservedCount: 1 } },
    { new: true },
  );

  if (!counter) {
    // Rollback portion
    await Menu.updateOne(
      { date, 'dishes.dishId': new mongoose.Types.ObjectId(dishId) },
      { $inc: { 'dishes.$.availablePortions': 1 } },
    );
    throw new ConflictError('SLOT_FULL', 'Créneau complet');
  }

  // 3. Création de la commande avec QR signé HMAC
  const orderId = new mongoose.Types.ObjectId();
  const qrCode = signOrderQr(String(orderId), String(user._id), date);

  try {
    const order = await Order.create({
      _id: orderId,
      userId: user._id,
      studentMatricule: user.matricule,
      studentName: `${user.firstName} ${user.lastName}`,
      dishId: new mongoose.Types.ObjectId(dishId),
      dishName,
      slotId: slotConfig.code,
      slotLabel: slotConfig.label,
      date,
      status: 'received',
      qrCode,
    });

    res.status(201).json({
      ...(order as unknown as { toApiJson: () => Record<string, unknown> }).toApiJson(),
      serverTime: new Date().toISOString(),
    });
  } catch (err) {
    // Rollback portion & slot counter en cas de course critique (index unique userId+date)
    await Promise.all([
      Menu.updateOne(
        { date, 'dishes.dishId': new mongoose.Types.ObjectId(dishId) },
        { $inc: { 'dishes.$.availablePortions': 1 } },
      ),
      SlotCounter.updateOne({ date, slotId }, { $inc: { reservedCount: -1 } }),
    ]);
    if (typeof err === 'object' && err !== null && 'code' in err && (err as { code?: number }).code === 11000) {
      throw new ConflictError('ALREADY_ORDERED', 'Vous avez déjà une commande active pour cette date.');
    }
    throw err;
  }
});

// Commande du jour pour l'élève connecté
router.get('/today', requireAuth, requireRole('student'), async (req, res) => {
  const todayStr = toApiDate(new Date());
  const order = await Order.findOne({
    userId: req.auth!.userId,
    date: todayStr,
    status: { $ne: 'cancelled' },
  });

  if (!order) {
    throw new NotFoundError('Aucune commande pour aujourd\'hui.');
  }

  res.json({
    ...(order as unknown as { toApiJson: () => Record<string, unknown> }).toApiJson(),
    serverTime: new Date().toISOString(),
  });
});

// Historique paginé des commandes de l'élève connecté (RM-14)
router.get('/my', requireAuth, requireRole('student'), async (req, res) => {
  const page = Math.max(Number(req.query.page) || 1, 1);
  const limit = Math.min(Math.max(Number(req.query.limit) || 20, 1), 50);
  const skip = (page - 1) * limit;

  const filter = { userId: req.auth!.userId };
  const [items, total] = await Promise.all([
    Order.find(filter).sort({ date: -1, createdAt: -1 }).skip(skip).limit(limit),
    Order.countDocuments(filter),
  ]);

  res.json({
    items: items.map((o) => (o as unknown as { toApiJson: () => Record<string, unknown> }).toApiJson()),
    page,
    limit,
    total,
    serverTime: new Date().toISOString(),
  });
});

// Annulation d'une commande par son propriétaire (RM-05, RM-14, RM-16)
router.delete('/:id', requireAuth, requireRole('student'), async (req, res) => {
  const orderId = String(req.params.id);
  if (!mongoose.Types.ObjectId.isValid(orderId)) {
    throw new NotFoundError('Commande introuvable.');
  }

  const order = await Order.findById(orderId);
  if (!order) {
    throw new NotFoundError('Commande introuvable.');
  }

  // Autorisation objet (CA-5 / Section 5)
  if (String(order.userId) !== req.auth!.userId) {
    throw new ForbiddenError("Vous n'avez pas l'autorisation d'annuler cette commande.");
  }

  if (order.status === 'cancelled') {
    throw new ConflictError('ALREADY_CANCELLED', 'Cette commande est déjà annulée.');
  }
  if (order.status === 'collected') {
    throw new ConflictError('ALREADY_COLLECTED', 'Impossible d\'annuler une commande déjà récupérée.');
  }

  const cutoffTime = await getCutoffTime();
  if (isPastCutoff(order.date, cutoffTime)) {
    throw new ConflictError('ORDER_CLOSED', `L'annulation est close après ${cutoffTime}.`);
  }

  const updated = await Order.findOneAndUpdate(
    { _id: order._id, userId: order.userId, status: { $nin: ['collected', 'cancelled'] } },
    { $set: { status: 'cancelled' } },
    { new: true },
  );

  if (updated) {
    await Promise.all([
      Menu.updateOne(
        { date: order.date, 'dishes.dishId': order.dishId },
        { $inc: { 'dishes.$.availablePortions': 1 } },
      ),
      SlotCounter.updateOne(
        { date: order.date, slotId: order.slotId, reservedCount: { $gt: 0 } },
        { $inc: { reservedCount: -1 } },
      ),
    ]);
  }

  res.json({ ok: true, serverTime: new Date().toISOString() });
});

// --- Endpoints Personnel & Admin ---

// EF-44 : Synthèse du jour
router.get('/summary', requireAuth, requireRole('staff', 'admin'), async (req, res) => {
  const dateStr = typeof req.query.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date)
    ? req.query.date
    : toApiDate(new Date());

  const orders = await Order.find({ date: dateStr, status: { $ne: 'cancelled' } }).lean();
  const byDish = new Map<string, number>();
  let served = 0;

  for (const o of orders) {
    byDish.set(o.dishName, (byDish.get(o.dishName) ?? 0) + 1);
    if (o.status === 'collected') served++;
  }

  res.json({
    portions: Array.from(byDish.entries()).map(([dishName, count]) => ({ dishName, count })),
    served,
    total: orders.length,
    serverTime: new Date().toISOString(),
  });
});

// EF-41 : Liste des commandes par créneau avec recherche et pagination
router.get('/', requireAuth, requireRole('staff', 'admin'), async (req, res) => {
  const dateStr = typeof req.query.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date)
    ? req.query.date
    : toApiDate(new Date());
  const page = Math.max(Number(req.query.page) || 1, 1);
  const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 50);
  const skip = (page - 1) * limit;

  const filter: Record<string, unknown> = { date: dateStr, status: { $ne: 'cancelled' } };
  if (typeof req.query.slotId === 'string' && req.query.slotId.trim()) {
    filter.slotId = req.query.slotId.trim();
  }
  if (typeof req.query.q === 'string' && req.query.q.trim()) {
    const q = req.query.q.trim();
    filter.$or = [
      { studentName: { $regex: q, $options: 'i' } },
      { studentMatricule: { $regex: q, $options: 'i' } },
    ];
  }

  const [items, total] = await Promise.all([
    Order.find(filter).sort({ createdAt: 1 }).skip(skip).limit(limit),
    Order.countDocuments(filter),
  ]);

  res.json({
    items: items.map((o) => (o as unknown as { toApiJson: () => Record<string, unknown> }).toApiJson()),
    page,
    limit,
    total,
    serverTime: new Date().toISOString(),
  });
});

// EF-42 / RM-07 : Passage à preparing ou ready (jamais collected manuellement)
const statusUpdateSchema = z.object({
  status: z.enum(['preparing', 'ready']),
});

router.patch('/:id/status', requireAuth, requireRole('staff', 'admin'), validateBody(statusUpdateSchema), async (req, res) => {
  const orderId = String(req.params.id);
  const order = await Order.findById(orderId);
  if (!order) throw new NotFoundError('Commande introuvable.');

  const target = req.body.status as OrderStatus;
  const allowedFrom: Record<string, string[]> = {
    preparing: ['received'],
    ready: ['received', 'preparing'],
  };

  if (!allowedFrom[target]?.includes(order.status)) {
    throw new ConflictError('INVALID_TRANSITION', `Transition invalide depuis ${order.status} vers ${target}.`);
  }

  order.status = target;
  await order.save();

  if (target === 'ready') {
    void sendOrderReadyPush({
      userId: String(order.userId),
      orderId: String(order._id),
      dishName: order.dishName,
      slotLabel: order.slotLabel,
    });
  }

  res.json({
    ...(order as unknown as { toApiJson: () => Record<string, unknown> }).toApiJson(),
    serverTime: new Date().toISOString(),
  });
});

// EF-43 : Marquer toutes les commandes d'un créneau comme prêtes
const bulkStatusSchema = z.object({
  slotId: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  status: z.literal('ready'),
});

router.post('/status-bulk', requireAuth, requireRole('staff', 'admin'), validateBody(bulkStatusSchema), async (req, res) => {
  const filter = {
    date: req.body.date,
    slotId: req.body.slotId,
    status: { $in: ['received', 'preparing'] },
  };
  const targets = await Order.find(filter).select('_id userId dishName slotLabel').lean();
  const result = await Order.updateMany(filter, { $set: { status: 'ready' } });

  for (const o of targets) {
    void sendOrderReadyPush({
      userId: String(o.userId),
      orderId: String(o._id),
      dishName: o.dishName,
      slotLabel: o.slotLabel,
    });
  }

  res.json({ modifiedCount: result.modifiedCount, serverTime: new Date().toISOString() });
});

// EF-40 / RM-08 / CA-3 : Vérification QR repas
const scanSchema = z.object({
  code: z.string().min(1, 'Code QR requis'),
});

router.post('/scan', requireAuth, requireRole('staff', 'admin'), validateBody(scanSchema), async (req, res) => {
  const verified = verifyOrderQr(req.body.code);
  if (!verified) {
    res.json({
      status: 'no_order',
      message: 'QR Code invalide ou non reconnu.',
      serverTime: new Date().toISOString(),
    });
    return;
  }

  const order = await Order.findById(verified.orderId);
  if (!order) {
    res.json({
      status: 'no_order',
      message: 'Aucune commande correspondante.',
      serverTime: new Date().toISOString(),
    });
    return;
  }

  const todayStr = toApiDate(new Date());
  if (order.date !== todayStr) {
    res.json({
      status: 'expired',
      studentName: order.studentName,
      matricule: order.studentMatricule,
      message: `Ce repas correspond à une commande du ${order.date}.`,
      serverTime: new Date().toISOString(),
    });
    return;
  }

  if (order.status === 'cancelled') {
    res.json({
      status: 'no_order',
      studentName: order.studentName,
      matricule: order.studentMatricule,
      message: 'Cette commande a été annulée.',
      serverTime: new Date().toISOString(),
    });
    return;
  }

  if (order.status === 'collected') {
    res.json({
      status: 'already_used',
      studentName: order.studentName,
      matricule: order.studentMatricule,
      servedAt: order.servedAt?.toISOString(),
      message: `Ce QR Code a déjà été utilisé.`,
      serverTime: new Date().toISOString(),
    });
    return;
  }

  const student = await User.findById(order.userId).lean();
  if (!student || !isUserEligible(student)) {
    res.json({
      status: 'subscription_expired',
      studentName: order.studentName,
      matricule: order.studentMatricule,
      message: "L'abonnement de cet élève a expiré.",
      serverTime: new Date().toISOString(),
    });
    return;
  }

  res.json({
    status: 'valid',
    studentName: order.studentName,
    matricule: order.studentMatricule,
    order: (order as unknown as { toApiJson: () => Record<string, unknown> }).toApiJson(),
    serverTime: new Date().toISOString(),
  });
});

// RM-07 / RM-08 : Validation finale du retrait (collected) uniquement via endpoint de service après scan
router.post('/:id/serve', requireAuth, requireRole('staff', 'admin'), async (req, res) => {
  const orderId = String(req.params.id);
  const todayStr = toApiDate(new Date());

  const updated = await Order.findOneAndUpdate(
    {
      _id: orderId,
      date: todayStr,
      status: { $in: ['received', 'preparing', 'ready'] },
    },
    { $set: { status: 'collected', servedAt: new Date() } },
    { new: true },
  );

  if (!updated) {
    const existing = await Order.findById(orderId).lean();
    if (!existing) throw new NotFoundError('Commande introuvable.');
    if (existing.status === 'collected') {
      throw new ConflictError('ALREADY_USED', 'Ce repas a déjà été servi.');
    }
    throw new ConflictError('INVALID_ORDER', 'Cette commande ne peut pas être servie.');
  }

  res.json({
    ...(updated as unknown as { toApiJson: () => Record<string, unknown> }).toApiJson(),
    serverTime: new Date().toISOString(),
  });
});

export default router;
