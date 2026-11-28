import mongoose, { Document, Schema, Types } from 'mongoose';

export interface IMenuDishItem {
  dishId: Types.ObjectId;
  portions: number;
  availablePortions: number;
}

export interface IMenu extends Document {
  date: string; // YYYY-MM-DD (UTC+0)
  published: boolean;
  dishes: IMenuDishItem[];
  createdAt: Date;
  updatedAt: Date;
}

const menuSchema = new Schema<IMenu>(
  {
    date: { type: String, required: true, unique: true, index: true },
    published: { type: Boolean, default: true },
    dishes: [
      {
        dishId: { type: Schema.Types.ObjectId, ref: 'Dish', required: true },
        portions: { type: Number, required: true, min: 0 },
        availablePortions: { type: Number, required: true, min: 0 },
      },
    ],
  },
  { timestamps: true },
);

export const Menu = mongoose.model<IMenu>('Menu', menuSchema);
