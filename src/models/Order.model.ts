import mongoose, { Document, Schema, Types } from 'mongoose';
import { ORDER_STATUS, ORDER_STATUS_LIST, OrderStatus } from '../constants/orderStatus';

export interface IOrderCustomer {
  name: string;
  phone: string;
  whatsapp?: string;
  email?: string;
}

export interface IShippingAddress {
  line1: string;
  landmark?: string;
  city: string;
  state: string;
  pincode: string;
}

export interface IOrderItem {
  product: Types.ObjectId;
  nameSnapshot: string;
  imageSnapshot?: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
  customizationValues?: Record<string, string>;
}

export interface IOrderStatusHistory {
  status: OrderStatus;
  note?: string;
  updatedAt: Date;
}

export interface IOrder extends Document {
  orderNumber: string;
  customer: IOrderCustomer;
  shippingAddress: IShippingAddress;
  items: IOrderItem[];
  subtotal: number;
  deliveryCharge: number;
  totalAmount: number;
  paymentMethod: 'COD';
  status: OrderStatus;
  statusHistory: IOrderStatusHistory[];
  customerNote?: string;
  adminNote?: string;
  whatsappShared: boolean;
  idempotencyKey?: string;
  createdAt: Date;
  updatedAt: Date;
}

const orderItemSchema = new Schema<IOrderItem>(
  {
    product: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
    nameSnapshot: { type: String, required: true, trim: true },
    imageSnapshot: { type: String, trim: true },
    unitPrice: { type: Number, required: true, min: 0 },
    quantity: { type: Number, required: true, min: 1 },
    lineTotal: { type: Number, required: true, min: 0 },
    customizationValues: {
      type: Map,
      of: String,
    },
  },
  { _id: false }
);

const statusHistorySchema = new Schema<IOrderStatusHistory>(
  {
    status: { type: String, enum: ORDER_STATUS_LIST, required: true },
    note: { type: String, trim: true },
    updatedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const orderSchema = new Schema<IOrder>(
  {
    orderNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    customer: {
      name: { type: String, required: true, trim: true },
      phone: { type: String, required: true, trim: true },
      whatsapp: { type: String, trim: true },
      email: { type: String, trim: true, lowercase: true },
    },
    shippingAddress: {
      line1: { type: String, required: true, trim: true },
      landmark: { type: String, trim: true },
      city: { type: String, required: true, trim: true },
      state: { type: String, required: true, trim: true, default: 'Rajasthan' },
      pincode: { type: String, required: true, trim: true },
    },
    items: {
      type: [orderItemSchema],
      required: true,
      validate: {
        validator: (val: IOrderItem[]) => val.length > 0,
        message: 'Order must contain at least one item',
      },
    },
    subtotal: { type: Number, required: true, min: 0 },
    deliveryCharge: { type: Number, required: true, min: 0 },
    totalAmount: { type: Number, required: true, min: 0 },
    paymentMethod: {
      type: String,
      enum: ['COD'],
      default: 'COD',
    },
    status: {
      type: String,
      enum: ORDER_STATUS_LIST,
      default: ORDER_STATUS.PENDING,
    },
    statusHistory: {
      type: [statusHistorySchema],
      default: [],
    },
    customerNote: { type: String, trim: true },
    adminNote: { type: String, trim: true },
    whatsappShared: { type: Boolean, default: false },
    idempotencyKey: { type: String, trim: true, unique: true, sparse: true },
  },
  {
    timestamps: true,
  }
);

orderSchema.index({ 'customer.phone': 1, createdAt: -1 });
orderSchema.index({ status: 1, createdAt: -1 });

export const Order = mongoose.model<IOrder>('Order', orderSchema);
