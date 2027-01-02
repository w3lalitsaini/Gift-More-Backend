import crypto from 'crypto';
import mongoose from 'mongoose';
import { HTTP_STATUS } from '../constants/httpStatus';
import {
  ALLOWED_ORDER_TRANSITIONS,
  ORDER_STATUS,
  OrderStatus,
} from '../constants/orderStatus';
import { IOrder, IOrderItem, Order } from '../models/Order.model';
import { IProduct, Product } from '../models/Product.model';
import { StoreSettings } from '../models/StoreSettings.model';
import { AppError } from '../utils/AppError';
import { buildOrderWhatsAppUrl } from '../utils/whatsapp';
import {
  sendAdminNewOrderEmail,
  sendOrderConfirmationEmail,
  sendOrderStatusEmail,
} from './email.service';
import { getPublicSettings } from './settings.service';

export interface CreateOrderInput {
  customer: {
    name: string;
    phone: string;
    whatsapp?: string;
    email?: string;
  };
  shippingAddress: {
    line1: string;
    landmark?: string;
    city: string;
    state: string;
    pincode: string;
  };
  items: Array<{
    productId: string;
    quantity: number;
    customizationValues?: Record<string, string>;
  }>;
  customerNote?: string;
  idempotencyKey?: string;
}

function generateOrderNumber(): string {
  const year = new Date().getFullYear();
  const suffix = crypto.randomInt(100000, 999999);
  return `GM-${year}-${suffix}`;
}

function validateAndSanitizeCustomizations(
  product: IProduct,
  provided?: Record<string, string>
): Record<string, string> | undefined {
  if (!product.isCustomizable || product.customizationFields.length === 0) {
    return undefined;
  }

  const inputMap = provided ?? {};
  const sanitized: Record<string, string> = {};

  for (const field of product.customizationFields) {
    const rawVal = inputMap[field.label];
    const trimmed = typeof rawVal === 'string' ? rawVal.trim() : '';

    if (field.required && !trimmed) {
      throw new AppError(
        `Customization field "${field.label}" is required for "${product.name}"`,
        HTTP_STATUS.BAD_REQUEST
      );
    }

    if (!trimmed) continue;

    if (field.maxLength && trimmed.length > field.maxLength) {
      throw new AppError(
        `"${field.label}" for "${product.name}" exceeds maximum length of ${field.maxLength}`,
        HTTP_STATUS.BAD_REQUEST
      );
    }

    if (
      field.type === 'select' &&
      field.options &&
      field.options.length > 0 &&
      !field.options.includes(trimmed)
    ) {
      throw new AppError(
        `Invalid option selected for "${field.label}" on "${product.name}"`,
        HTTP_STATUS.BAD_REQUEST
      );
    }

    sanitized[field.label] = trimmed;
  }

  return Object.keys(sanitized).length > 0 ? sanitized : undefined;
}

function buildWhatsappUrlForOrder(order: IOrder, storeWhatsappNumber: string): string {
  const formattedAddress = [
    order.shippingAddress.line1,
    order.shippingAddress.landmark,
    order.shippingAddress.city,
    order.shippingAddress.state,
    order.shippingAddress.pincode,
  ]
    .filter(Boolean)
    .join(', ');

  return buildOrderWhatsAppUrl({
    orderNumber: order.orderNumber,
    customerName: order.customer.name,
    phone: order.customer.phone,
    address: formattedAddress,
    items: order.items.map((item) => ({
      name: item.nameSnapshot,
      quantity: item.quantity,
      lineTotal: item.lineTotal,
      customizationValues:
        item.customizationValues instanceof Map
          ? Object.fromEntries(item.customizationValues.entries())
          : item.customizationValues,
    })),
    totalAmount: order.totalAmount,
    storeWhatsappNumber,
  });
}

function isDuplicateKeyError(error: unknown, field: string): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: number }).code === 11000 &&
    'keyPattern' in error &&
    Boolean((error as { keyPattern?: Record<string, unknown> }).keyPattern?.[field])
  );
}

export async function createCodOrder(input: CreateOrderInput): Promise<{
  order: IOrder;
  whatsappUrl: string;
}> {
  const session = await mongoose.startSession();
  let createdOrder: IOrder | null = null;
  let isNewOrder = false;
  let storeWhatsappNumber = '+918233277125';

  try {
    await session.withTransaction(async () => {
      const settings =
        (await StoreSettings.findOne().session(session)) ?? (await getPublicSettings());
      storeWhatsappNumber = settings.whatsappNumber;

      if (!settings.isStoreOpen) {
        throw new AppError(
          'Store is currently paused for new orders. Please contact us on WhatsApp.',
          HTTP_STATUS.BAD_REQUEST
        );
      }

      if (!settings.codEnabled) {
        throw new AppError(
          'Cash on Delivery is currently disabled.',
          HTTP_STATUS.BAD_REQUEST
        );
      }

      if (input.idempotencyKey) {
        const existingOrder = await Order.findOne({ idempotencyKey: input.idempotencyKey }).session(
          session
        );
        if (existingOrder) {
          createdOrder = existingOrder;
          isNewOrder = false;
          return;
        }
      }

      const orderItems: IOrderItem[] = [];
      let subtotal = 0;

      for (const requestedItem of input.items) {
        const product = await Product.findById(requestedItem.productId).session(session);

        if (!product || !product.isActive) {
          throw new AppError(
            'One or more selected products are unavailable',
            HTTP_STATUS.BAD_REQUEST
          );
        }

        if (product.pricingType === 'price_on_request' || typeof product.price !== 'number') {
          throw new AppError(
            `"${product.name}" is Price on Request and cannot be checked out directly. Please use WhatsApp or Customize a Gift.`,
            HTTP_STATUS.BAD_REQUEST
          );
        }

        const sanitizedCustomizations = validateAndSanitizeCustomizations(
          product,
          requestedItem.customizationValues
        );

        const updatedProduct = await Product.findOneAndUpdate(
          { _id: product._id, stock: { $gte: requestedItem.quantity }, isActive: true },
          { $inc: { stock: -requestedItem.quantity } },
          { new: true, session }
        );

        if (!updatedProduct) {
          throw new AppError(
            `Insufficient stock for "${product.name}". Available: ${product.stock}`,
            HTTP_STATUS.CONFLICT
          );
        }

        const unitPrice = product.price;
        const lineTotal = unitPrice * requestedItem.quantity;
        subtotal += lineTotal;

        orderItems.push({
          product: product._id,
          nameSnapshot: product.name,
          imageSnapshot: product.images[0]?.url,
          unitPrice,
          quantity: requestedItem.quantity,
          lineTotal,
          customizationValues: sanitizedCustomizations,
        });
      }

      const deliveryCharge =
        subtotal >= settings.freeDeliveryThreshold ? 0 : settings.deliveryCharge;
      const totalAmount = subtotal + deliveryCharge;

      for (let attempt = 1; attempt <= 5; attempt++) {
        try {
          const [saved] = await Order.create(
            [
              {
                orderNumber: generateOrderNumber(),
                customer: input.customer,
                shippingAddress: input.shippingAddress,
                items: orderItems,
                subtotal,
                deliveryCharge,
                totalAmount,
                paymentMethod: 'COD',
                status: ORDER_STATUS.PENDING,
                statusHistory: [
                  {
                    status: ORDER_STATUS.PENDING,
                    note: 'Order placed via Cash on Delivery',
                    updatedAt: new Date(),
                  },
                ],
                customerNote: input.customerNote,
                ...(input.idempotencyKey ? { idempotencyKey: input.idempotencyKey } : {}),
              },
            ],
            { session }
          );
          createdOrder = saved;
          isNewOrder = true;
          break;
        } catch (err) {
          if (isDuplicateKeyError(err, 'orderNumber') && attempt < 5) {
            continue;
          }
          throw err;
        }
      }
    });
  } catch (error) {
    // Handle concurrent duplicate submission with the same idempotencyKey
    if (input.idempotencyKey && isDuplicateKeyError(error, 'idempotencyKey')) {
      const existing = await Order.findOne({ idempotencyKey: input.idempotencyKey });
      if (existing) {
        const settings = await getPublicSettings();
        return {
          order: existing,
          whatsappUrl: buildWhatsappUrlForOrder(existing, settings.whatsappNumber),
        };
      }
    }
    throw error;
  } finally {
    await session.endSession();
  }

  if (!createdOrder) {
    throw new AppError('Order creation failed', HTTP_STATUS.INTERNAL_SERVER_ERROR);
  }

  const finalOrder: IOrder = createdOrder;
  const whatsappUrl = buildWhatsappUrlForOrder(finalOrder, storeWhatsappNumber);

  // Send notifications ONLY after transaction commit and ONLY for newly created orders
  if (isNewOrder) {
    if (finalOrder.customer.email) {
      void sendOrderConfirmationEmail({
        to: finalOrder.customer.email,
        customerName: finalOrder.customer.name,
        orderNumber: finalOrder.orderNumber,
        totalAmount: finalOrder.totalAmount,
        items: finalOrder.items.map((i) => ({
          nameSnapshot: i.nameSnapshot,
          quantity: i.quantity,
          lineTotal: i.lineTotal,
        })),
        whatsappUrl,
      }).catch((err) => console.error('Order confirmation email failed:', err));
    }

    void sendAdminNewOrderEmail({
      orderNumber: finalOrder.orderNumber,
      customerName: finalOrder.customer.name,
      phone: finalOrder.customer.phone,
      totalAmount: finalOrder.totalAmount,
      city: finalOrder.shippingAddress.city,
    }).catch((err) => console.error('Admin new order email failed:', err));
  }

  return { order: finalOrder, whatsappUrl };
}

export interface PublicOrderTrackingDto {
  orderNumber: string;
  status: OrderStatus;
  createdAt: Date;
  items: Array<{
    nameSnapshot: string;
    imageSnapshot?: string;
    quantity: number;
    lineTotal: number;
  }>;
  subtotal: number;
  deliveryCharge: number;
  totalAmount: number;
  statusHistory: Array<{
    status: OrderStatus;
    note?: string;
    updatedAt: Date;
  }>;
}

export async function trackCustomerOrder(
  orderNumber: string,
  phone: string
): Promise<PublicOrderTrackingDto> {
  const order = await Order.findOne({
    orderNumber: orderNumber.trim().toUpperCase(),
    'customer.phone': phone.trim(),
  }).lean();

  if (!order) {
    throw new AppError(
      'No matching order found. Please check your Order ID and phone number.',
      HTTP_STATUS.NOT_FOUND
    );
  }

  return {
    orderNumber: order.orderNumber,
    status: order.status,
    createdAt: order.createdAt,
    items: order.items.map((item) => ({
      nameSnapshot: item.nameSnapshot,
      ...(item.imageSnapshot ? { imageSnapshot: item.imageSnapshot } : {}),
      quantity: item.quantity,
      lineTotal: item.lineTotal,
    })),
    subtotal: order.subtotal,
    deliveryCharge: order.deliveryCharge,
    totalAmount: order.totalAmount,
    statusHistory: order.statusHistory.map((entry) => ({
      status: entry.status,
      ...(entry.note ? { note: entry.note } : {}),
      updatedAt: entry.updatedAt,
    })),
  };
}

export async function listAdminOrders(filters: {
  status?: string;
  search?: string;
  page: number;
  limit: number;
}): Promise<{
  items: IOrder[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}> {
  const query: Record<string, unknown> = {};

  if (filters.status) {
    query.status = filters.status;
  }

  if (filters.search) {
    const safeRegex = new RegExp(filters.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    query.$or = [
      { orderNumber: safeRegex },
      { 'customer.name': safeRegex },
      { 'customer.phone': safeRegex },
    ];
  }

  const skip = (filters.page - 1) * filters.limit;

  const [items, total] = await Promise.all([
    Order.find(query).sort({ createdAt: -1 }).skip(skip).limit(filters.limit),
    Order.countDocuments(query),
  ]);

  return {
    items,
    pagination: {
      page: filters.page,
      limit: filters.limit,
      total,
      totalPages: Math.ceil(total / filters.limit),
    },
  };
}

export async function getAdminOrderById(id: string): Promise<IOrder> {
  const order = await Order.findById(id).populate('items.product', 'slug images');
  if (!order) {
    throw new AppError('Order not found', HTTP_STATUS.NOT_FOUND);
  }
  return order;
}

export async function updateOrderStatus(
  id: string,
  status: OrderStatus,
  note?: string,
  adminNote?: string
): Promise<IOrder> {
  const session = await mongoose.startSession();
  let updatedOrder: IOrder | null = null;
  let statusChanged = false;

  try {
    await session.withTransaction(async () => {
      const order = await Order.findById(id).session(session);
      if (!order) {
        throw new AppError('Order not found', HTTP_STATUS.NOT_FOUND);
      }

      if (order.status === status) {
        if (order.status === ORDER_STATUS.CANCELLED && adminNote === undefined) {
          throw new AppError(
            'Invalid order status transition from "cancelled" to "cancelled"',
            HTTP_STATUS.BAD_REQUEST
          );
        }
        if (adminNote === undefined) {
          updatedOrder = order;
          return;
        }
      }

      if (order.status !== status) {
        const allowedNext = ALLOWED_ORDER_TRANSITIONS[order.status] ?? [];
        if (!allowedNext.includes(status)) {
          throw new AppError(
            `Invalid order status transition from "${order.status}" to "${status}"`,
            HTTP_STATUS.BAD_REQUEST
          );
        }
        statusChanged = true;
      }

      const historyEntry = {
        status,
        note: note || `Status updated to ${status}`,
        updatedAt: new Date(),
      };

      const saved = await Order.findOneAndUpdate(
        { _id: id, status: order.status },
        {
          $set: {
            status,
            ...(adminNote !== undefined ? { adminNote } : {}),
          },
          ...(statusChanged ? { $push: { statusHistory: historyEntry } } : {}),
        },
        { new: true, session }
      );

      if (!saved) {
        throw new AppError(
          'Order status changed concurrently. Please refresh and try again.',
          HTTP_STATUS.CONFLICT
        );
      }

      if (statusChanged && status === ORDER_STATUS.CANCELLED) {
        for (const item of order.items) {
          const restored = await Product.findByIdAndUpdate(
            item.product,
            { $inc: { stock: item.quantity } },
            { new: true, session }
          );
          if (!restored) {
            throw new AppError(
              `Failed to restore stock for product ${item.nameSnapshot}`,
              HTTP_STATUS.INTERNAL_SERVER_ERROR
            );
          }
        }
      }

      updatedOrder = saved;
    });
  } finally {
    await session.endSession();
  }

  if (!updatedOrder) {
    throw new AppError('Order update failed', HTTP_STATUS.INTERNAL_SERVER_ERROR);
  }

  const finalOrder: IOrder = updatedOrder;

  if (statusChanged && finalOrder.customer.email) {
    void sendOrderStatusEmail({
      to: finalOrder.customer.email,
      customerName: finalOrder.customer.name,
      orderNumber: finalOrder.orderNumber,
      status,
      note,
    }).catch((err) => console.error('Order status email failed:', err));
  }

  return finalOrder;
}
