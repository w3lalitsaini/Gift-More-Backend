import { z } from 'zod';

export const updateSettingsSchema = z.object({
  storeName: z.string().min(2).max(100).optional(),
  address: z.string().min(5).max(300).optional(),
  whatsappNumber: z.string().min(10).max(20).optional(),
  instagramUrl: z.string().url().optional(),
  supportEmail: z.string().email().optional().or(z.literal('')),
  deliveryCharge: z.number().min(0).max(5000).optional(),
  freeDeliveryThreshold: z.number().min(0).max(100000).optional(),
  codEnabled: z.boolean().optional(),
  announcementText: z.string().max(250).optional(),
  isStoreOpen: z.boolean().optional(),
});

export const deleteImageSchema = z.object({
  publicId: z.string().min(1, 'publicId is required'),
});
