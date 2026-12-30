import { z } from 'zod';

export const mongoIdParamSchema = z.object({
  id: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid ID format'),
});

export const slugParamSchema = z.object({
  slug: z.string().min(1, 'Slug is required'),
});

const imageSchema = z.object({
  url: z.string().url('Valid image URL is required'),
  publicId: z.string().min(1, 'publicId is required'),
});

export const createCategorySchema = z.object({
  name: z.string().min(2, 'Category name must be at least 2 characters').max(80),
  slug: z.string().min(2).max(100).optional(),
  description: z.string().max(500).optional(),
  image: imageSchema.optional(),
  displayOrder: z.number().int().min(0).optional(),
  isActive: z.boolean().optional(),
});

export const updateCategorySchema = createCategorySchema.partial();
