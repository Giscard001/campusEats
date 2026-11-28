import { getEnv } from '../config/env';
import { AppSetting, TimeSlotConfig } from '../models/TimeSlotConfig';

const DEFAULT_SLOTS = [
  { code: 'slot_1', label: '13h00 - 13h15', startTime: '13:00', endTime: '13:15', capacity: 50, active: true, order: 1 },
  { code: 'slot_2', label: '13h15 - 13h30', startTime: '13:15', endTime: '13:30', capacity: 50, active: true, order: 2 },
  { code: 'slot_3', label: '13h30 - 13h45', startTime: '13:30', endTime: '13:45', capacity: 50, active: true, order: 3 },
  { code: 'slot_4', label: '13h45 - 14h00', startTime: '13:45', endTime: '14:00', capacity: 50, active: true, order: 4 },
];

export async function ensureDefaults(): Promise<void> {
  const count = await TimeSlotConfig.countDocuments();
  if (count === 0) {
    await TimeSlotConfig.insertMany(DEFAULT_SLOTS);
  }

  const existingCutoff = await AppSetting.findOne({ key: 'cutoffTime' });
  if (!existingCutoff) {
    await AppSetting.create({ key: 'cutoffTime', value: getEnv().CUTOFF_TIME });
  }
}

export async function getCutoffTime(): Promise<string> {
  const setting = await AppSetting.findOne({ key: 'cutoffTime' }).lean();
  return setting?.value ?? getEnv().CUTOFF_TIME;
}
