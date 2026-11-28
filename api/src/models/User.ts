import mongoose, { Document, Schema } from 'mongoose';

export type UserRole = 'student' | 'staff' | 'admin';
export type AccountStatus = 'active' | 'pending' | 'suspended';
export type EligibilityType = 'scholarship' | 'subscribed' | 'none';

export interface IUser extends Document {
  firstName: string;
  lastName: string;
  matricule: string;
  role: UserRole;
  status: AccountStatus;
  eligibility: EligibilityType;
  className?: string;
  subscriptionEnd?: Date;
  passwordHash: string;
  identityQr?: string;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<IUser>(
  {
    firstName: { type: String, required: true, trim: true },
    lastName: { type: String, required: true, trim: true },
    matricule: { type: String, required: true, unique: true, uppercase: true, trim: true },
    role: { type: String, enum: ['student', 'staff', 'admin'], default: 'student', index: true },
    status: { type: String, enum: ['active', 'pending', 'suspended'], default: 'active', index: true },
    eligibility: { type: String, enum: ['scholarship', 'subscribed', 'none'], default: 'none', index: true },
    className: { type: String, trim: true },
    subscriptionEnd: { type: Date },
    passwordHash: { type: String, required: true },
    identityQr: { type: String },
  },
  { timestamps: true },
);

userSchema.methods.toApiJson = function () {
  return {
    id: String(this._id),
    firstName: this.firstName,
    lastName: this.lastName,
    matricule: this.matricule,
    role: this.role,
    status: this.status,
    eligibility: this.eligibility,
    ...(this.className ? { className: this.className } : {}),
    ...(this.subscriptionEnd ? { subscriptionEnd: this.subscriptionEnd.toISOString() } : {}),
  };
};

export const User = mongoose.model<IUser>('User', userSchema);
