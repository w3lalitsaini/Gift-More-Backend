import { z } from 'zod';
import { ORDER_STATUS_LIST } from '../constants/orderStatus';

const phoneRegex = /^[6-9]\d{9}$/;
const pincodeRegex = /^\d{6}$/;

export const createOrderSchema = z.object({
  customer: z.object({
    name: z.string().min(2, 'Customer name is required').max(100),
    phone: z.string().regex(phoneRegex, 'Enter a valid 10-digit Indian mobile number'),
    whatsapp: z
      .string()
      .regex(phoneRegex, 'Enter a valid 10-digit WhatsApp number')
      .optional()
      .or(z.literal('')),
    email: z.string().email('Invalid email address').optional().or(z.literal('')),
  }),
  shippingAddress: z.object({
    line1: z.string().min(5, 'Street / house address is required').max(250),
    landmark: z.string().max(150).optional(),
    city: z.string().min(2, 'City is required').max(80),
    state: z.string().min(2, 'State is required').max(80).default('Rajasthan'),
    pincode: z.string().regex(pincodeRegex, 'Enter a valid 6-digit pincode'),
  }),
  items: z
    .array(
      z.object({
        productId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid product ID'),
        quantity: z.number().int().min(1, 'Quantity must be at least 1').max(50),
        customizationValues: z.record(z.string(), z.string().max(500)).optional(),
      })
    )
    .min(1, 'Order must contain at least one item'),
  customerNote: z.string().max(500).optional(),
  idempotencyKey: z.string().min(8).max(80).optional(),
});

export const trackOrderSchema = z.object({
  orderNumber: z.string().min(3, 'Order number is required').max(30),
  phone: z.string().regex(phoneRegex, 'Enter the 10-digit phone number used for the order'),
});

export const updateOrderStatusSchema = z.object({
  status: z.enum(ORDER_STATUS_LIST as [string, ...string[]]),
  note: z.string().max(300).optional(),
  adminNote: z.string().max(500).optional(),
});

export const listOrdersQuerySchema = z.object({
  status: z.enum(ORDER_STATUS_LIST as [string, ...string[]]).optional(),
  search: z.string().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
