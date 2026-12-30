import mongoose, { Document, Schema, Types } from 'mongoose';
import {
  CUSTOM_REQUEST_STATUS,
  CUSTOM_REQUEST_STATUS_LIST,
  CustomRequestStatus,
} from '../constants/orderStatus';

export interface IReferenceImage {
  url: string;
  publicId: string;
}

export interface ICustomRequest extends Document {
  requestNumber: string;
  customerName: string;
  phone: string;
  whatsapp?: string;
  product?: Types.ObjectId;
  giftType: string;
  occasion?: string;
  budgetRange?: string;
  description: string;
  referenceImages: IReferenceImage[];
  neededByDate?: Date;
  quotedPrice?: number;
  status: CustomRequestStatus;
  adminNotes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const referenceImageSchema = new Schema<IReferenceImage>(
  {
    url: { type: String, required: true, trim: true },
    publicId: { type: String, required: true, trim: true },
  },
  { _id: false }
);

const customRequestSchema = new Schema<ICustomRequest>(
  {
    requestNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    customerName: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    whatsapp: { type: String, trim: true },
    product: { type: Schema.Types.ObjectId, ref: 'Product' },
    giftType: { type: String, required: true, trim: true },
    occasion: { type: String, trim: true },
    budgetRange: { type: String, trim: true },
    description: { type: String, required: true, trim: true },
    referenceImages: {
      type: [referenceImageSchema],
      default: [],
    },
    neededByDate: { type: Date },
    quotedPrice: { type: Number, min: 0 },
    status: {
      type: String,
      enum: CUSTOM_REQUEST_STATUS_LIST,
      default: CUSTOM_REQUEST_STATUS.NEW,
    },
    adminNotes: { type: String, trim: true },
  },
  {
    timestamps: true,
  }
);

customRequestSchema.index({ status: 1, createdAt: -1 });

export const CustomRequest = mongoose.model<ICustomRequest>('CustomRequest', customRequestSchema);
