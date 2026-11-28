import mongoose, { Document, Schema } from 'mongoose';

export interface IScholarship extends Document {
  lastName: string;
  firstName: string;
  matricule: string;
  className?: string;
  lastNameNorm: string;
  firstNameNorm: string;
  matriculeNorm: string;
  createdAt: Date;
}

const scholarshipSchema = new Schema<IScholarship>(
  {
    lastName: { type: String, required: true, trim: true },
    firstName: { type: String, required: true, trim: true },
    matricule: { type: String, required: true, unique: true, uppercase: true, trim: true },
    className: { type: String, trim: true },
    lastNameNorm: { type: String, required: true, index: true },
    firstNameNorm: { type: String, required: true, index: true },
    matriculeNorm: { type: String, required: true, unique: true },
  },
  { timestamps: true },
);

export const Scholarship = mongoose.model<IScholarship>('Scholarship', scholarshipSchema);
