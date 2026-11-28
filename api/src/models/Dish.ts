import mongoose, { Document, Schema } from 'mongoose';

export interface IDish extends Document {
  name: string;
  description: string;
  photoUrl?: string;
  createdAt: Date;
  updatedAt: Date;
}

const dishSchema = new Schema<IDish>(
  {
    name: { type: String, required: true, trim: true },
    description: { type: String, default: '', trim: true },
    photoUrl: { type: String },
  },
  { timestamps: true },
);

export const Dish = mongoose.model<IDish>('Dish', dishSchema);
