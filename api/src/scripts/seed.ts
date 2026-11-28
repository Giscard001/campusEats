import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { getEnv } from '../config/env';
import { Dish } from '../models/Dish';
import { Menu } from '../models/Menu';
import { Scholarship } from '../models/Scholarship';
import { User } from '../models/User';
import { ensureDefaults } from '../services/defaults';
import { addCalendarMonths, normalizeText, toApiDate } from '../utils/normalize';
import { signIdentityQr } from '../utils/qr';

async function seed() {
  const env = getEnv();
  await mongoose.connect(env.MONGODB_URI);
  await ensureDefaults();

  const defaultPassHash = await bcrypt.hash('Campus2026!', 10);

  // 1. Premier administrateur (RM-18)
  const admin = await User.findOneAndUpdate(
    { matricule: 'ADM001' },
    {
      $setOnInsert: {
        firstName: 'Aminata',
        lastName: 'Kaboré',
        matricule: 'ADM001',
        role: 'admin',
        status: 'active',
        eligibility: 'none',
        passwordHash: defaultPassHash,
      },
    },
    { upsert: true, new: true },
  );
  if (!admin.identityQr) {
    admin.identityQr = signIdentityQr(String(admin._id), admin.matricule);
    await admin.save();
  }

  // 2. Personnel de cantine
  const staff = await User.findOneAndUpdate(
    { matricule: 'STF001' },
    {
      $setOnInsert: {
        firstName: 'Mariam',
        lastName: 'Ouédraogo',
        matricule: 'STF001',
        role: 'staff',
        status: 'active',
        eligibility: 'none',
        passwordHash: defaultPassHash,
      },
    },
    { upsert: true, new: true },
  );
  if (!staff.identityQr) {
    staff.identityQr = signIdentityQr(String(staff._id), staff.matricule);
    await staff.save();
  }

  // 3. Liste officielle des boursiers
  const scholars = [
    { lastName: 'Sawadogo', firstName: 'Ousmane', matricule: 'STU001', className: 'L3 Info' },
    { lastName: 'Ouédraogo', firstName: 'Aminata', matricule: 'STU002', className: 'L2 Gestion' },
    { lastName: 'Traoré', firstName: 'Moussa', matricule: 'STU003', className: 'L1 Génie Civil' },
  ];

  for (const s of scholars) {
    await Scholarship.findOneAndUpdate(
      { matriculeNorm: s.matricule },
      {
        $setOnInsert: {
          ...s,
          lastNameNorm: normalizeText(s.lastName),
          firstNameNorm: normalizeText(s.firstName),
          matriculeNorm: s.matricule,
        },
      },
      { upsert: true },
    );
  }

  // 4. Élève boursier + élève abonné de démonstration
  const stu1 = await User.findOneAndUpdate(
    { matricule: 'STU001' },
    {
      $setOnInsert: {
        firstName: 'Ousmane',
        lastName: 'Sawadogo',
        matricule: 'STU001',
        role: 'student',
        status: 'active',
        eligibility: 'scholarship',
        className: 'L3 Info',
        passwordHash: defaultPassHash,
      },
    },
    { upsert: true, new: true },
  );
  if (!stu1.identityQr) {
    stu1.identityQr = signIdentityQr(String(stu1._id), stu1.matricule);
    await stu1.save();
  }

  const stu2 = await User.findOneAndUpdate(
    { matricule: 'STU010' },
    {
      $setOnInsert: {
        firstName: 'Issa',
        lastName: 'Compaoré',
        matricule: 'STU010',
        role: 'student',
        status: 'active',
        eligibility: 'subscribed',
        className: 'L2 Électronique',
        subscriptionEnd: addCalendarMonths(new Date(), 1),
        passwordHash: defaultPassHash,
      },
    },
    { upsert: true, new: true },
  );
  if (!stu2.identityQr) {
    stu2.identityQr = signIdentityQr(String(stu2._id), stu2.matricule);
    await stu2.save();
  }

  // 5. Plats & Menus du jour + demain
  const dishDefs = [
    { name: 'Riz gras au bœuf & légumes locaux', description: 'Riz parfumé cuit dans une sauce tomate au bœuf tendre et légumes du marché.' },
    { name: 'Tô de maïs & sauce gombo frais', description: 'Tô traditionnel servi avec une sauce gombo aux épices et poisson fumé.' },
    { name: 'Haricots sautés & plantains frits', description: 'Haricots blancs mijotés accompagnés de bananes plantains dorées.' },
  ];

  const dishes = [];
  for (const d of dishDefs) {
    let dish = await Dish.findOne({ name: d.name });
    if (!dish) {
      dish = await Dish.create(d);
    }
    dishes.push(dish);
  }

  const today = new Date();
  const tomorrow = new Date(today.getTime() + 24 * 60 * 60 * 1000);

  for (const dateStr of [toApiDate(today), toApiDate(tomorrow)]) {
    await Menu.findOneAndUpdate(
      { date: dateStr },
      {
        $setOnInsert: {
          date: dateStr,
          published: true,
          dishes: dishes.map((d) => ({
            dishId: d._id,
            portions: 120,
            availablePortions: 120,
          })),
        },
      },
      { upsert: true },
    );
  }

  console.log('Seed terminé avec succès :');
  console.log('- Admin     : ADM001 / Campus2026!');
  console.log('- Personnel : STF001 / Campus2026!');
  console.log('- Boursier  : STU001 / Campus2026!');
  console.log('- Abonné    : STU010 / Campus2026!');
  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error('Erreur seed:', err);
  process.exit(1);
});
