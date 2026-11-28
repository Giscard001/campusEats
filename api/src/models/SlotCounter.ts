import mongoose, { Document, Schema } from 'mongoose';

export interface ISlotCounter extends Document {
  date: string; // YYYY-MM-DD
  slotId: string; // TimeSlotConfig.code or _id string
  reservedCount: number;
}

const slotCounterSchema = new Schema<ISlotCounter>({
  date: { type: String, required: true },
  slotId: { type: String, required: true },
  reservedCount: { type: Number, required: true, default: 0, min: 0 },
});

slotCounterSchema.index({ date: 1, slotId: 1 }, { unique: true });

export const SlotCounter = mongoose.model<ISlotCounter>('SlotCounter', slotCounterSchema);
