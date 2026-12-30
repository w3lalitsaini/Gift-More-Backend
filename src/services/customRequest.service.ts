import crypto from 'crypto';
import { HTTP_STATUS } from '../constants/httpStatus';
import { CustomRequestStatus } from '../constants/orderStatus';
import { CustomRequest, ICustomRequest } from '../models/CustomRequest.model';
import { AppError } from '../utils/AppError';
import { sendAdminNewCustomRequestEmail } from './email.service';

function generateRequestNumber(): string {
  const year = new Date().getFullYear();
  const suffix = crypto.randomInt(100000, 999999);
  return `CR-${year}-${suffix}`;
}

export async function createCustomRequest(data: {
  customerName: string;
  phone: string;
  whatsapp?: string;
  productId?: string;
  giftType: string;
  occasion?: string;
  budgetRange?: string;
  description: string;
  referenceImages: Array<{ url: string; publicId: string }>;
  neededByDate?: string;
}): Promise<ICustomRequest> {
  const created = await CustomRequest.create({
    requestNumber: generateRequestNumber(),
    customerName: data.customerName,
    phone: data.phone,
    whatsapp: data.whatsapp || undefined,
    product: data.productId || undefined,
    giftType: data.giftType,
    occasion: data.occasion,
    budgetRange: data.budgetRange,
    description: data.description,
    referenceImages: data.referenceImages,
    neededByDate: data.neededByDate ? new Date(data.neededByDate) : undefined,
  });

  void sendAdminNewCustomRequestEmail({
    requestNumber: created.requestNumber,
    customerName: created.customerName,
    phone: created.phone,
    giftType: created.giftType,
  }).catch((err) => console.error('Admin custom request email failed:', err));

  return created;
}

export async function listCustomRequests(filters: {
  status?: string;
  page: number;
  limit: number;
}): Promise<{
  items: ICustomRequest[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}> {
  const query: Record<string, unknown> = {};
  if (filters.status) {
    query.status = filters.status;
  }

  const skip = (filters.page - 1) * filters.limit;

  const [items, total] = await Promise.all([
    CustomRequest.find(query)
      .populate('product', 'name slug')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(filters.limit),
    CustomRequest.countDocuments(query),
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

export async function updateCustomRequest(
  id: string,
  data: {
    status?: CustomRequestStatus;
    quotedPrice?: number;
    adminNotes?: string;
  }
): Promise<ICustomRequest> {
  const updated = await CustomRequest.findByIdAndUpdate(id, data, {
    new: true,
    runValidators: true,
  }).populate('product', 'name slug');

  if (!updated) {
    throw new AppError('Custom request not found', HTTP_STATUS.NOT_FOUND);
  }
  return updated;
}
