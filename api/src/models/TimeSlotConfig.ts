import mongoose, { Document, Schema } from 'mongoose';

export interface ITimeSlotConfig extends Document {
  code: string; // e.g. 'slot_1'
  label: string;
  startTime: string;
  endTime: string;
  capacity: number;
  active: boolean;
  order: number;
}

const timeSlotConfigSchema = new Schema<ITimeSlotConfig>({
  code: { type: String, required: true, unique: true },
  label: { type: String, required: true },
  startTime: { type: String, required: true },
  endTime: { type: String, required: true },
  capacity: { type: Number, required: true, min: 1, default: 50 },
  active: { type: Boolean, default: true },
  order: { type: Number, default: 0 },
});

export const TimeSlotConfig = mongoose.model<ITimeSlotConfig>('TimeSlotConfig', timeSlotConfigSchema);

export interface IAppSetting extends Document {
  key: string;
  value: string;
}

const appSettingSchema = new Schema<IAppSetting>({
  key: { type: String, required: true, unique: true },
  value: { type: String, required: true },
});

export const AppSetting = mongoose.model<IAppSetting>('AppSetting', appSettingSchema);
