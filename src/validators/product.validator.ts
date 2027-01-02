import { z } from 'zod';

const productImageSchema = z.object({
  url: z.string().url('Valid image URL is required'),
  publicId: z.string().min(1, 'publicId is required'),
  alt: z.string().max(150).optional(),
});

const customizationFieldSchema = z.object({
  label: z.string().min(1, 'Field label is required').max(100),
  type: z.enum(['text', 'textarea', 'select']).default('text'),
  required: z.boolean().default(false),
  options: z.array(z.string().min(1)).optional(),
  maxLength: z.number().int().positive().optional(),
});

const baseProductSchema = z.object({
  name: z.string().min(2, 'Product name is required').max(150),
  slug: z.string().min(2).max(180).optional(),
  shortDescription: z.string().max(220).optional(),
  description: z.string().min(5, 'Description is required').max(5000),
  category: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Valid category ID is required'),
  images: z.array(productImageSchema).default([]),
  pricingType: z.enum(['fixed', 'price_on_request']).default('fixed'),
  price: z.number().min(0).optional(),
  compareAtPrice: z.number().min(0).optional(),
  stock: z.number().int().min(0).default(0),
  sku: z.string().max(60).optional(),
  isCustomizable: z.boolean().default(false),
  customizationFields: z.array(customizationFieldSchema).default([]),
  tags: z.array(z.string().min(1).max(40)).default([]),
  isFeatured: z.boolean().default(false),
  isActive: z.boolean().default(true),
});

export const createProductSchema = baseProductSchema.refine(
  (data) => data.pricingType !== 'fixed' || typeof data.price === 'number',
  {
    message: 'Price is required when pricingType is fixed',
    path: ['price'],
  }
);

export const updateProductSchema = baseProductSchema.partial().refine(
  (data) => data.pricingType !== 'fixed' || data.price === undefined || data.price >= 0,
  {
    message: 'Price must be non-negative',
    path: ['price'],
  }
);

export const updateStockSchema = z.object({
  stock: z.number().int().min(0, 'Stock cannot be negative'),
});

export const validateCartSchema = z.object({
  items: z
    .array(
      z.object({
        productId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid product ID'),
        quantity: z.number().int().min(1).max(50),
      })
    )
    .min(1)
    .max(50),
});

export const listProductsQuerySchema = z.object({
  search: z.string().optional(),
  category: z.string().optional(),
  minPrice: z.coerce.number().min(0).optional(),
  maxPrice: z.coerce.number().min(0).optional(),
  pricingType: z.enum(['fixed', 'price_on_request']).optional(),
  featured: z.enum(['true', 'false']).optional(),
  sort: z.enum(['newest', 'price_asc', 'price_desc']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});
