import mongoose, { Document, Schema, Types } from 'mongoose';

export interface IProductImage {
  url: string;
  publicId: string;
  alt?: string;
}

export interface ICustomizationField {
  label: string;
  type: 'text' | 'textarea' | 'select';
  required: boolean;
  options?: string[];
  maxLength?: number;
}

export type PricingType = 'fixed' | 'price_on_request';

export interface IProduct extends Document {
  name: string;
  slug: string;
  shortDescription?: string;
  description: string;
  category: Types.ObjectId;
  images: IProductImage[];
  pricingType: PricingType;
  price?: number;
  compareAtPrice?: number;
  stock: number;
  sku?: string;
  isCustomizable: boolean;
  customizationFields: ICustomizationField[];
  tags: string[];
  isFeatured: boolean;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const customizationFieldSchema = new Schema<ICustomizationField>(
  {
    label: { type: String, required: true, trim: true },
    type: { type: String, enum: ['text', 'textarea', 'select'], default: 'text' },
    required: { type: Boolean, default: false },
    options: [{ type: String, trim: true }],
    maxLength: { type: Number, min: 1 },
  },
  { _id: false }
);

const productImageSchema = new Schema<IProductImage>(
  {
    url: { type: String, required: true, trim: true },
    publicId: { type: String, required: true, trim: true },
    alt: { type: String, trim: true },
  },
  { _id: false }
);

const productSchema = new Schema<IProduct>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    shortDescription: {
      type: String,
      trim: true,
      maxlength: 220,
    },
    description: {
      type: String,
      required: true,
      trim: true,
    },
    category: {
      type: Schema.Types.ObjectId,
      ref: 'Category',
      required: true,
    },
    images: {
      type: [productImageSchema],
      default: [],
    },
    pricingType: {
      type: String,
      enum: ['fixed', 'price_on_request'],
      default: 'fixed',
    },
    price: {
      type: Number,
      min: 0,
      required: function (this: IProduct) {
        return this.pricingType === 'fixed';
      },
    },
    compareAtPrice: {
      type: Number,
      min: 0,
    },
    stock: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    sku: {
      type: String,
      trim: true,
    },
    isCustomizable: {
      type: Boolean,
      default: false,
    },
    customizationFields: {
      type: [customizationFieldSchema],
      default: [],
    },
    tags: {
      type: [String],
      default: [],
    },
    isFeatured: {
      type: Boolean,
      default: false,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

productSchema.index({ category: 1, isActive: 1 });
productSchema.index({ isFeatured: 1, isActive: 1 });
productSchema.index({ name: 'text', shortDescription: 'text', tags: 'text' });

export const Product = mongoose.model<IProduct>('Product', productSchema);
