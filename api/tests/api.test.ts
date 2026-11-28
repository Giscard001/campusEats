import bcrypt from 'bcryptjs';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { Dish } from '../src/models/Dish';
import { Menu } from '../src/models/Menu';
import { Order } from '../src/models/Order';
import { Scholarship } from '../src/models/Scholarship';
import { SlotCounter } from '../src/models/SlotCounter';
import { AppSetting, TimeSlotConfig } from '../src/models/TimeSlotConfig';
import { User } from '../src/models/User';
import { ensureDefaults } from '../src/services/defaults';
import { addCalendarMonths, normalizeText, toApiDate } from '../src/utils/normalize';

let mongod: MongoMemoryServer;
let app: ReturnType<typeof createApp>;

function futureApiDate(daysAhead = 2): string {
  return toApiDate(new Date(Date.now() + daysAhead * 24 * 60 * 60 * 1000));
}

describe('CampusEats API — Intégration & Autorisations', () => {
  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    mongod = await MongoMemoryServer.create();
    await mongoose.connect(mongod.getUri());
    app = createApp();
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await mongod.stop();
  });

  beforeEach(async () => {
    await mongoose.connection.dropDatabase();
    await ensureDefaults();
  });

  async function seedUser(opts: {
    matricule: string;
    role: 'student' | 'staff' | 'admin';
    eligibility?: 'scholarship' | 'subscribed' | 'none';
    status?: 'active' | 'pending';
    subscriptionEnd?: Date;
  }) {
    const passwordHash = await bcrypt.hash('Campus2026!', 10);
    const user = await User.create({
      firstName: 'Test',
      lastName: opts.matricule,
      matricule: opts.matricule,
      role: opts.role,
      status: opts.status ?? 'active',
      eligibility: opts.eligibility ?? 'none',
      subscriptionEnd: opts.subscriptionEnd,
      passwordHash,
    });
    const loginRes = await request(app)
      .post('/auth/login')
      .send({ matricule: opts.matricule, password: 'Campus2026!' });
    return { user, token: loginRes.body.accessToken as string, refreshToken: loginRes.body.refreshToken as string };
  }

  it('CA-6 : addCalendarMonths ajuste la fin de mois (31/12 + 2 mois -> 28 ou 29/02)', () => {
    const dec31 = new Date(Date.UTC(2026, 11, 31));
    const feb = addCalendarMonths(dec31, 2);
    expect(feb.toISOString().slice(0, 10)).toBe('2027-02-28');

    const dec31Leap = new Date(Date.UTC(2023, 11, 31));
    const febLeap = addCalendarMonths(dec31Leap, 2);
    expect(febLeap.toISOString().slice(0, 10)).toBe('2024-02-29');
  });

  it('Auth : inscription boursier vérifié, refresh rotatif, et logout révoque', async () => {
    await Scholarship.create({
      lastName: 'Sawadogo',
      firstName: 'Ousmane',
      matricule: 'STU900',
      lastNameNorm: normalizeText('Sawadogo'),
      firstNameNorm: normalizeText('Ousmane'),
      matriculeNorm: 'STU900',
    });

    const reg = await request(app).post('/auth/register').send({
      matricule: 'STU900',
      firstName: 'Ousmane',
      lastName: 'Sawadogo',
      password: 'Password123',
      isScholarship: true,
    });
    expect(reg.status).toBe(201);
    expect(reg.body.user.eligibility).toBe('scholarship');
    expect(reg.body.user.status).toBe('active');

    const refreshRes = await request(app).post('/auth/refresh').send({ refreshToken: reg.body.refreshToken });
    expect(refreshRes.status).toBe(200);
    expect(refreshRes.body.accessToken).toBeTruthy();

    // L'ancien refresh token ne doit plus fonctionner (rotation)
    const reuseRes = await request(app).post('/auth/refresh').send({ refreshToken: reg.body.refreshToken });
    expect(reuseRes.status).toBe(401);
  });

  it('Autorisation par rôle : un élève ne peut ni créer un plat ni accéder aux routes personnel/admin', async () => {
    const { token: studentToken } = await seedUser({ matricule: 'STU101', role: 'student', eligibility: 'scholarship' });
    const { token: staffToken } = await seedUser({ matricule: 'STF101', role: 'staff' });

    const dishAttempt = await request(app)
      .post('/dishes')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ name: 'Riz', description: 'Test' });
    expect(dishAttempt.status).toBe(403);

    const staffOrdersAttempt = await request(app)
      .get('/orders/summary')
      .set('Authorization', `Bearer ${studentToken}`);
    expect(staffOrdersAttempt.status).toBe(403);

    // Le personnel ne peut pas modifier la configuration des créneaux (admin uniquement)
    const staffSlotConfigAttempt = await request(app)
      .put('/slots/config')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ cutoffTime: '10:00', slots: [] });
    expect(staffSlotConfigAttempt.status).toBe(403);
  });

  it('CA-4 & CA-5 : élève non éligible refusé (NOT_ELIGIBLE) et élève B ne peut annuler la commande de A (403)', async () => {
    const { token: tokenA } = await seedUser({ matricule: 'STU201', role: 'student', eligibility: 'scholarship' });
    const { token: tokenB } = await seedUser({ matricule: 'STU202', role: 'student', eligibility: 'none' });

    const dish = await Dish.create({ name: 'Riz gras', description: 'Test' });
    const date = futureApiDate(2);
    await Menu.create({
      date,
      published: true,
      dishes: [{ dishId: dish._id, portions: 10, availablePortions: 10 }],
    });

    // B non éligible -> 409 NOT_ELIGIBLE
    const ineligibleRes = await request(app)
      .post('/orders')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ dishId: String(dish._id), slotId: 'slot_1', date });
    expect(ineligibleRes.status).toBe(409);
    expect(ineligibleRes.body.code).toBe('NOT_ELIGIBLE');

    // A commande avec succès
    const orderRes = await request(app)
      .post('/orders')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ dishId: String(dish._id), slotId: 'slot_1', date });
    expect(orderRes.status).toBe(201);
    const orderId = orderRes.body.id;

    // B tente d'annuler la commande de A -> 403
    const cancelByB = await request(app)
      .delete(`/orders/${orderId}`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(cancelByB.status).toBe(403);
  });

  it('CA-1 : concurrence sur la dernière place d’un créneau -> 1 succès et 1 SLOT_FULL', async () => {
    const { token: tokenA } = await seedUser({ matricule: 'STU301', role: 'student', eligibility: 'scholarship' });
    const { token: tokenB } = await seedUser({ matricule: 'STU302', role: 'student', eligibility: 'scholarship' });

    await TimeSlotConfig.updateOne({ code: 'slot_1' }, { $set: { capacity: 1 } });
    const dish = await Dish.create({ name: 'Tô', description: 'Test' });
    const date = futureApiDate(3);
    await Menu.create({
      date,
      published: true,
      dishes: [{ dishId: dish._id, portions: 10, availablePortions: 10 }],
    });

    const [resA, resB] = await Promise.all([
      request(app).post('/orders').set('Authorization', `Bearer ${tokenA}`).send({ dishId: String(dish._id), slotId: 'slot_1', date }),
      request(app).post('/orders').set('Authorization', `Bearer ${tokenB}`).send({ dishId: String(dish._id), slotId: 'slot_1', date }),
    ]);

    const statuses = [resA.status, resB.status].sort();
    expect(statuses).toEqual([201, 409]);
    const failed = resA.status === 409 ? resA : resB;
    expect(failed.body.code).toBe('SLOT_FULL');

    const counter = await SlotCounter.findOne({ date, slotId: 'slot_1' }).lean();
    expect(counter?.reservedCount).toBe(1);
  });

  it('CA-2 : heure limite dépassée -> ORDER_CLOSED', async () => {
    const { token } = await seedUser({ matricule: 'STU401', role: 'student', eligibility: 'scholarship' });
    await AppSetting.findOneAndUpdate({ key: 'cutoffTime' }, { $set: { value: '00:00' } }, { upsert: true });

    const dish = await Dish.create({ name: 'Haricots', description: 'Test' });
    const today = toApiDate(new Date());
    await Menu.create({
      date: today,
      published: true,
      dishes: [{ dishId: dish._id, portions: 10, availablePortions: 10 }],
    });

    const res = await request(app)
      .post('/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({ dishId: String(dish._id), slotId: 'slot_1', date: today });
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('ORDER_CLOSED');
  });

  it('CA-3 : scan QR valide -> serve -> second scan renvoie already_used', async () => {
    const { token: studentToken } = await seedUser({ matricule: 'STU501', role: 'student', eligibility: 'scholarship' });
    const { token: staffToken } = await seedUser({ matricule: 'STF501', role: 'staff' });

    // Mettre une heure limite future pour commander aujourd'hui
    await AppSetting.findOneAndUpdate({ key: 'cutoffTime' }, { $set: { value: '23:59' } }, { upsert: true });

    const dish = await Dish.create({ name: 'Riz sauce', description: 'Test' });
    const today = toApiDate(new Date());
    await Menu.create({
      date: today,
      published: true,
      dishes: [{ dishId: dish._id, portions: 10, availablePortions: 10 }],
    });

    const orderRes = await request(app)
      .post('/orders')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ dishId: String(dish._id), slotId: 'slot_1', date: today });
    expect(orderRes.status).toBe(201);
    const { id: orderId, qrCode } = orderRes.body;

    // 1er scan -> valid
    const scan1 = await request(app)
      .post('/orders/scan')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ code: qrCode });
    expect(scan1.status).toBe(200);
    expect(scan1.body.status).toBe('valid');

    // Validation du retrait
    const serveRes = await request(app)
      .post(`/orders/${orderId}/serve`)
      .set('Authorization', `Bearer ${staffToken}`);
    expect(serveRes.status).toBe(200);
    expect(serveRes.body.status).toBe('collected');

    // 2ème scan -> already_used
    const scan2 = await request(app)
      .post('/orders/scan')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ code: qrCode });
    expect(scan2.status).toBe(200);
    expect(scan2.body.status).toBe('already_used');
    expect(scan2.body.servedAt).toBeTruthy();

    const saved = await Order.findById(orderId).lean();
    expect(saved?.status).toBe('collected');
  });

  it('Autorisation : le personnel ne peut pas corriger un abonnement (403)', async () => {
    const { user: student } = await seedUser({ matricule: 'STU601', role: 'student', eligibility: 'none' });
    const { token: staffToken } = await seedUser({ matricule: 'STF601', role: 'staff' });

    const res = await request(app)
      .post('/subscriptions/correct')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ userId: String(student._id), monthsDelta: 1, reason: 'Tentative non autorisée' });
    expect(res.status).toBe(403);
  });

  it('RM-15 : commande refusée si aucun menu publié (MENU_UNAVAILABLE)', async () => {
    const { token } = await seedUser({ matricule: 'STU602', role: 'student', eligibility: 'scholarship' });
    const dish = await Dish.create({ name: 'Tô sauce gombo', description: 'Test' });
    const date = futureApiDate(3);

    const res = await request(app)
      .post('/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({ dishId: String(dish._id), slotId: 'slot_1', date });
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('MENU_UNAVAILABLE');
  });

  it('EF-45 : enregistrement abonnement via QR identité permanent (CE_ID)', async () => {
    const { token: staffToken } = await seedUser({ matricule: 'STF602', role: 'staff' });
    const { token: stuToken } = await seedUser({ matricule: 'STU603', role: 'student', eligibility: 'none' });

    const qrRes = await request(app)
      .get('/auth/identity-qr')
      .set('Authorization', `Bearer ${stuToken}`);
    expect(qrRes.status).toBe(200);
    expect(qrRes.body.identityQr).toMatch(/^CE_ID:/);

    const subRes = await request(app)
      .post('/subscriptions')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ identityQr: qrRes.body.identityQr, months: 2 });
    expect(subRes.status).toBe(201);
    expect(subRes.body.user.eligibility).toBe('subscribed');
    expect(subRes.body.monthsAdded).toBe(2);
  });

  it('RM-10 : import CSV boursiers gère doublons et lignes invalides', async () => {
    const { token: adminToken } = await seedUser({ matricule: 'ADM601', role: 'admin' });
    const csv = [
      'nom,prenom,matricule,classe',
      'Ouedraogo,Awa,STU701,L1 Info',
      'Ouedraogo,Awa,STU701,L1 Info',
      'LigneInvalide,,',
      'Kone,Issa,AB,L2 Gestion',
    ].join('\n');

    const res = await request(app)
      .post('/scholarships/import')
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('file', Buffer.from(csv, 'utf8'), 'boursiers.csv');

    expect(res.status).toBe(200);
    expect(res.body.added).toBe(1);
    expect(res.body.duplicates).toBe(1);
    expect(res.body.errors).toHaveLength(2);
  });
});
