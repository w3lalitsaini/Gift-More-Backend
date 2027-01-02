import crypto from 'crypto';
import { HTTP_STATUS } from '../constants/httpStatus';
import {
  ALLOWED_ORDER_TRANSITIONS,
  ORDER_STATUS,
  OrderStatus,
} from '../constants/orderStatus';
import { IOrder, IOrderItem, Order } from '../models/Order.model';
import { IProduct, Product } from '../models/Product.model';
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

async function createOrderWithRetry(
  orderPayload: Record<string, unknown>
): Promise<IOrder> {
  const maxAttempts = 5;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await Order.create({
        ...orderPayload,
        orderNumber: generateOrderNumber(),
      });
    } catch (error) {
      const isDuplicateOrderNumber =
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        (error as { code?: number }).code === 11000 &&
        'keyPattern' in error &&
        Boolean((error as { keyPattern?: Record<string, unknown> }).keyPattern?.orderNumber);

      if (isDuplicateOrderNumber && attempt < maxAttempts) {
        continue;
      }
      throw error;
    }
  }
  throw new AppError('Could not generate a unique order number', HTTP_STATUS.INTERNAL_SERVER_ERROR);
}

export async function createCodOrder(input: CreateOrderInput): Promise<{
  order: IOrder;
  whatsappUrl: string;
}> {
  const settings = await getPublicSettings();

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

  // Prevent duplicate submission if client retries with same idempotencyKey
  if (input.idempotencyKey) {
    const existingOrder = await Order.findOne({ idempotencyKey: input.idempotencyKey });
    if (existingOrder) {
      const formattedAddress = [
        existingOrder.shippingAddress.line1,
        existingOrder.shippingAddress.landmark,
        existingOrder.shippingAddress.city,
        existingOrder.shippingAddress.state,
        existingOrder.shippingAddress.pincode,
      ]
        .filter(Boolean)
        .join(', ');

      const whatsappUrl = buildOrderWhatsAppUrl({
        orderNumber: existingOrder.orderNumber,
        customerName: existingOrder.customer.name,
        phone: existingOrder.customer.phone,
        address: formattedAddress,
        items: existingOrder.items.map((item) => ({
          name: item.nameSnapshot,
          quantity: item.quantity,
          lineTotal: item.lineTotal,
          customizationValues: item.customizationValues,
        })),
        totalAmount: existingOrder.totalAmount,
        storeWhatsappNumber: settings.whatsappNumber,
      });

      return { order: existingOrder, whatsappUrl };
    }
  }

  const decremented: Array<{ productId: string; quantity: number }> = [];
  const orderItems: IOrderItem[] = [];
  let subtotal = 0;

  try {
    for (const requestedItem of input.items) {
      const product = await Product.findById(requestedItem.productId);

      if (!product || !product.isActive) {
        throw new AppError('One or more selected products are unavailable', HTTP_STATUS.BAD_REQUEST);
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
        { new: true }
      );

      if (!updatedProduct) {
        throw new AppError(
          `Insufficient stock for "${product.name}". Available: ${product.stock}`,
          HTTP_STATUS.CONFLICT
        );
      }

      decremented.push({
        productId: product._id.toString(),
        quantity: requestedItem.quantity,
      });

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

    const order = await createOrderWithRetry({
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
    });

    const formattedAddress = [
      input.shippingAddress.line1,
      input.shippingAddress.landmark,
      input.shippingAddress.city,
      input.shippingAddress.state,
      input.shippingAddress.pincode,
    ]
      .filter(Boolean)
      .join(', ');

    const whatsappUrl = buildOrderWhatsAppUrl({
      orderNumber: order.orderNumber,
      customerName: order.customer.name,
      phone: order.customer.phone,
      address: formattedAddress,
      items: orderItems.map((item) => ({
        name: item.nameSnapshot,
        quantity: item.quantity,
        lineTotal: item.lineTotal,
        customizationValues: item.customizationValues,
      })),
      totalAmount: order.totalAmount,
      storeWhatsappNumber: settings.whatsappNumber,
    });

    if (order.customer.email) {
      void sendOrderConfirmationEmail({
        to: order.customer.email,
        customerName: order.customer.name,
        orderNumber: order.orderNumber,
        totalAmount: order.totalAmount,
        items: orderItems.map((i) => ({
          nameSnapshot: i.nameSnapshot,
          quantity: i.quantity,
          lineTotal: i.lineTotal,
        })),
        whatsappUrl,
      }).catch((err) => console.error('Order confirmation email failed:', err));
    }

    void sendAdminNewOrderEmail({
      orderNumber: order.orderNumber,
      customerName: order.customer.name,
      phone: order.customer.phone,
      totalAmount: order.totalAmount,
      city: order.shippingAddress.city,
    }).catch((err) => console.error('Admin new order email failed:', err));

    return { order, whatsappUrl };
  } catch (error) {
    for (const item of decremented) {
      await Product.findByIdAndUpdate(item.productId, {
        $inc: { stock: item.quantity },
      });
    }
    throw error;
  }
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
  const order = await Order.findById(id);
  if (!order) {
    throw new AppError('Order not found', HTTP_STATUS.NOT_FOUND);
  }

  if (order.status === status && adminNote === undefined) {
    return order;
  }

  if (order.status !== status) {
    const allowedNext = ALLOWED_ORDER_TRANSITIONS[order.status] ?? [];
    if (!allowedNext.includes(status)) {
      throw new AppError(
        `Invalid order status transition from "${order.status}" to "${status}"`,
        HTTP_STATUS.BAD_REQUEST
      );
    }
  }

  const historyEntry = {
    status,
    note: note || `Status updated to ${status}`,
    updatedAt: new Date(),
  };

  // Atomic status transition guard prevents concurrent double-cancellation stock inflation
  const updatedOrder = await Order.findOneAndUpdate(
    { _id: id, status: order.status },
    {
      $set: {
        status,
        ...(adminNote !== undefined ? { adminNote } : {}),
      },
      ...(order.status !== status ? { $push: { statusHistory: historyEntry } } : {}),
    },
    { new: true }
  );

  if (!updatedOrder) {
    throw new AppError(
      'Order status changed concurrently. Please refresh and try again.',
      HTTP_STATUS.CONFLICT
    );
  }

  if (status === ORDER_STATUS.CANCELLED && order.status !== ORDER_STATUS.CANCELLED) {
    for (const item of order.items) {
      await Product.findByIdAndUpdate(item.product, {
        $inc: { stock: item.quantity },
      });
    }
  }

  if (updatedOrder.customer.email && order.status !== status) {
    void sendOrderStatusEmail({
      to: updatedOrder.customer.email,
      customerName: updatedOrder.customer.name,
      orderNumber: updatedOrder.orderNumber,
      status,
      note,
    }).catch((err) => console.error('Order status email failed:', err));
  }

  return updatedOrder;
}
