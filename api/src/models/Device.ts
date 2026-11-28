import mongoose, { Document, Schema, Types } from 'mongoose';

export interface IDevice extends Document {
  userId: Types.ObjectId;
  fcmToken: string;
  createdAt: Date;
}

const deviceSchema = new Schema<IDevice>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    fcmToken: { type: String, required: true, unique: true },
  },
  { timestamps: true },
);

export const Device = mongoose.model<IDevice>('Device', deviceSchema);
