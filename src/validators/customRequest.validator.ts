import { z } from 'zod';
import { CUSTOM_REQUEST_STATUS_LIST } from '../constants/orderStatus';

const phoneRegex = /^[6-9]\d{9}$/;

export const createCustomRequestSchema = z.object({
  customerName: z.string().min(2, 'Name is required').max(100),
  phone: z.string().regex(phoneRegex, 'Enter a valid 10-digit Indian mobile number'),
  whatsapp: z
    .string()
    .regex(phoneRegex, 'Enter a valid 10-digit WhatsApp number')
    .optional()
    .or(z.literal('')),
  productId: z
    .string()
    .regex(/^[0-9a-fA-F]{24}$/, 'Invalid product ID')
    .optional(),
  giftType: z.string().min(2, 'Gift type is required').max(120),
  occasion: z.string().max(100).optional(),
  budgetRange: z.string().max(80).optional(),
  description: z.string().min(10, 'Please describe your custom gift idea').max(2000),
  referenceImages: z
    .array(
      z.object({
        url: z.string().url(),
        publicId: z.string().min(1),
      })
    )
    .max(5)
    .default([]),
  neededByDate: z.string().datetime().optional().or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional()),
});

export const updateCustomRequestSchema = z.object({
  status: z.enum(CUSTOM_REQUEST_STATUS_LIST as [string, ...string[]]).optional(),
  quotedPrice: z.number().min(0).optional(),
  adminNotes: z.string().max(1000).optional(),
});

export const listCustomRequestsQuerySchema = z.object({
  status: z.enum(CUSTOM_REQUEST_STATUS_LIST as [string, ...string[]]).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
