import mongoose, { Document, Schema, Types } from 'mongoose';

export type OrderStatus = 'received' | 'preparing' | 'ready' | 'collected' | 'cancelled';

export interface IOrder extends Document {
  userId: Types.ObjectId;
  studentMatricule: string;
  studentName: string;
  dishId: Types.ObjectId;
  dishName: string;
  slotId: string;
  slotLabel: string;
  date: string; // YYYY-MM-DD UTC+0
  status: OrderStatus;
  qrCode: string;
  servedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const orderSchema = new Schema<IOrder>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    studentMatricule: { type: String, required: true, index: true },
    studentName: { type: String, required: true },
    dishId: { type: Schema.Types.ObjectId, ref: 'Dish', required: true },
    dishName: { type: String, required: true },
    slotId: { type: String, required: true, index: true },
    slotLabel: { type: String, required: true },
    date: { type: String, required: true, index: true },
    status: {
      type: String,
      enum: ['received', 'preparing', 'ready', 'collected', 'cancelled'],
      default: 'received',
      index: true,
    },
    qrCode: { type: String, required: true, unique: true },
    servedAt: { type: Date },
  },
  { timestamps: true },
);

// RM-02 : Au plus une commande active (non annulée) par élève et par date
orderSchema.index(
  { userId: 1, date: 1 },
  {
    unique: true,
    partialFilterExpression: { status: { $ne: 'cancelled' } },
  },
);

orderSchema.methods.toApiJson = function () {
  return {
    id: String(this._id),
    userId: String(this.userId),
    studentMatricule: this.studentMatricule,
    studentName: this.studentName,
    dishId: String(this.dishId),
    dishName: this.dishName,
    slotId: this.slotId,
    slotLabel: this.slotLabel,
    date: this.date,
    status: this.status,
    qrCode: this.qrCode,
    createdAt: this.createdAt.toISOString(),
    ...(this.servedAt ? { servedAt: this.servedAt.toISOString() } : {}),
  };
};

export const Order = mongoose.model<IOrder>('Order', orderSchema);
