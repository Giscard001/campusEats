import mongoose, { Document, Schema, Types } from 'mongoose';

export interface ISubscription extends Document {
  userId: Types.ObjectId;
  monthsAdded: number;
  previousEnd?: Date;
  newEnd: Date;
  recordedBy: Types.ObjectId;
  reason?: string;
  isCorrection: boolean;
  createdAt: Date;
}

const subscriptionSchema = new Schema<ISubscription>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    monthsAdded: { type: Number, required: true },
    previousEnd: { type: Date },
    newEnd: { type: Date, required: true },
    recordedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    reason: { type: String, trim: true },
    isCorrection: { type: Boolean, default: false },
  },
  { timestamps: true },
);

export const Subscription = mongoose.model<ISubscription>('Subscription', subscriptionSchema);
