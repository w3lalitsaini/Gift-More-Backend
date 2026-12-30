import mongoose, { Document, Schema } from 'mongoose';

export interface IStoreSettings extends Document {
  storeName: string;
  address: string;
  whatsappNumber: string;
  instagramUrl: string;
  supportEmail?: string;
  deliveryCharge: number;
  freeDeliveryThreshold: number;
  codEnabled: boolean;
  announcementText?: string;
  isStoreOpen: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const storeSettingsSchema = new Schema<IStoreSettings>(
  {
    storeName: {
      type: String,
      required: true,
      default: 'Gift & more',
      trim: true,
    },
    address: {
      type: String,
      required: true,
      default: 'Nemji Market, Ranoli, Sikar, Rajasthan, India',
      trim: true,
    },
    whatsappNumber: {
      type: String,
      required: true,
      default: '+918233277125',
      trim: true,
    },
    instagramUrl: {
      type: String,
      required: true,
      default: 'https://instagram.com/giftn.more/',
      trim: true,
    },
    supportEmail: {
      type: String,
      trim: true,
    },
    deliveryCharge: {
      type: Number,
      required: true,
      min: 0,
      default: 50,
    },
    freeDeliveryThreshold: {
      type: Number,
      required: true,
      min: 0,
      default: 999,
    },
    codEnabled: {
      type: Boolean,
      default: true,
    },
    announcementText: {
      type: String,
      trim: true,
      default: 'Cash on Delivery available across Ranoli & Sikar • Custom Gifts Made to Order',
    },
    isStoreOpen: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

export const StoreSettings = mongoose.model<IStoreSettings>('StoreSettings', storeSettingsSchema);
