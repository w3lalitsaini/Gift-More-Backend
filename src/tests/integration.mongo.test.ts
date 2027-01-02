import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import type { NextFunction, Request, Response } from 'express';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  process.env.NODE_ENV = 'test';
  process.env.MONGODB_URI = 'mongodb://localhost:27017/gift_and_more_test';
  process.env.JWT_SECRET = 'integration_test_secret_at_least_32_characters_long';
  process.env.CLIENT_URL = 'http://localhost:5173';
});

import { ADMIN_ROLES } from '../constants/roles';
import { authenticateAdmin, requireRole } from '../middleware/auth.middleware';
import { AdminUser } from '../models/AdminUser.model';
import { Category } from '../models/Category.model';
import { CustomRequest } from '../models/CustomRequest.model';
import { Order } from '../models/Order.model';
import { Product } from '../models/Product.model';
import { StoreSettings } from '../models/StoreSettings.model';
import { requestAdminPasswordReset, resetAdminPassword } from '../services/auth.service';
import * as emailService from '../services/email.service';
import { createCodOrder, updateOrderStatus } from '../services/order.service';
import { archiveProduct, listProducts, restoreProduct } from '../services/product.service';
import * as uploadService from '../services/upload.service';
import { signAdminToken } from '../utils/jwt';

let replSet: MongoMemoryReplSet | undefined;

beforeAll(async () => {
  process.env.NODE_ENV = 'test';
  process.env.JWT_SECRET = 'integration_test_secret_at_least_32_characters_long';

  const externalUri = process.env.MONGO_TEST_URI;
  if (externalUri) {
    await mongoose.connect(externalUri);
  } else {
    replSet = await MongoMemoryReplSet.create({
      replSet: { count: 1, storageEngine: 'wiredTiger' },
    });
    await mongoose.connect(replSet.getUri());
  }

  await Promise.all([
    AdminUser.init(),
    Category.init(),
    Product.init(),
    Order.init(),
    CustomRequest.init(),
    StoreSettings.init(),
  ]);
});

afterAll(async () => {
  await mongoose.disconnect();
  if (replSet) {
    await replSet.stop();
  }
});

beforeEach(async () => {
  vi.restoreAllMocks();
  const collections = mongoose.connection.collections;
  for (const key of Object.keys(collections)) {
    await collections[key]?.deleteMany({});
  }
  await StoreSettings.create({
    storeName: 'Gift & more',
    address: 'Nemji Market, Ranoli, Sikar, Rajasthan, India',
    whatsappNumber: '+918233277125',
    instagramUrl: 'https://instagram.com/giftn.more/',
    deliveryCharge: 50,
    freeDeliveryThreshold: 999,
    codEnabled: true,
    isStoreOpen: true,
  });
});

async function seedCategoryAndProduct(overrides: Partial<{ stock: number; price: number; isActive: boolean }> = {}) {
  const uniqueSuffix = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const cat = await Category.create({
    name: `Mugs ${uniqueSuffix}`,
    slug: `mugs-${uniqueSuffix}`,
    isActive: true,
  });
  const prod = await Product.create({
    name: 'Custom Ceramic Mug',
    slug: `mug-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    description: 'Glossy 330ml mug',
    category: cat._id,
    pricingType: 'fixed',
    price: overrides.price ?? 299,
    stock: overrides.stock ?? 5,
    isActive: overrides.isActive ?? true,
    images: [{ url: 'https://example.com/mug.jpg', publicId: 'cloud/mug-1' }],
  });
  return { cat, prod };
}

describe('Real MongoDB Replica-Set Integration Tests', () => {
  describe('Inventory Transactions (12 Scenarios)', () => {
    const baseAddress = {
      line1: 'Nemji Market',
      city: 'Ranoli',
      state: 'Rajasthan',
      pincode: '332403',
    };

    it('1, 2, 3, 4. Deducts stock on success, fails on invalid/insufficient stock, and rolls back atomically', async () => {
      const { prod: p1 } = await seedCategoryAndProduct({ stock: 5 });
      const { prod: p2 } = await seedCategoryAndProduct({ stock: 1 });

      // 2. Invalid product fails
      await expect(
        createCodOrder({
          customer: { name: 'Aarav', phone: '9876543210' },
          shippingAddress: baseAddress,
          items: [{ productId: new mongoose.Types.ObjectId().toString(), quantity: 1 }],
        })
      ).rejects.toMatchObject({ statusCode: 400 });

      // 3 & 4. Item 1 has stock, Item 2 has insufficient stock (request 3 > 1) -> p1 rolled back to 5!
      await expect(
        createCodOrder({
          customer: { name: 'Aarav', phone: '9876543210' },
          shippingAddress: baseAddress,
          items: [
            { productId: p1._id.toString(), quantity: 2 },
            { productId: p2._id.toString(), quantity: 3 },
          ],
        })
      ).rejects.toMatchObject({ statusCode: 409 });

      const p1AfterFail = await Product.findById(p1._id);
      const p2AfterFail = await Product.findById(p2._id);
      expect(p1AfterFail?.stock).toBe(5);
      expect(p2AfterFail?.stock).toBe(1);
      expect(await Order.countDocuments()).toBe(0);

      // 1. Successful COD order deducts stock
      const { order } = await createCodOrder({
        customer: { name: 'Aarav', phone: '9876543210' },
        shippingAddress: baseAddress,
        items: [{ productId: p1._id.toString(), quantity: 2 }],
      });
      expect(order.totalAmount).toBe(299 * 2 + 50);
      expect((await Product.findById(p1._id))?.stock).toBe(3);
    });

    it('5. Two customers competing for final unit cannot oversell', async () => {
      const { prod } = await seedCategoryAndProduct({ stock: 1 });

      const results = await Promise.allSettled([
        createCodOrder({
          customer: { name: 'Buyer 1', phone: '9876543210' },
          shippingAddress: baseAddress,
          items: [{ productId: prod._id.toString(), quantity: 1 }],
        }),
        createCodOrder({
          customer: { name: 'Buyer 2', phone: '9876543211' },
          shippingAddress: baseAddress,
          items: [{ productId: prod._id.toString(), quantity: 1 }],
        }),
      ]);

      const fulfilled = results.filter((r) => r.status === 'fulfilled');
      const rejected = results.filter((r) => r.status === 'rejected');
      expect(fulfilled).toHaveLength(1);
      expect(rejected).toHaveLength(1);
      expect((await Product.findById(prod._id))?.stock).toBe(0);
      expect(await Order.countDocuments()).toBe(1);
    });

    it('6. Simultaneous submissions with same idempotencyKey create only one order', async () => {
      const { prod } = await seedCategoryAndProduct({ stock: 5 });
      const key = 'idem-key-unique-12345';

      const results = await Promise.allSettled([
        createCodOrder({
          customer: { name: 'Aarav', phone: '9876543210' },
          shippingAddress: baseAddress,
          items: [{ productId: prod._id.toString(), quantity: 2 }],
          idempotencyKey: key,
        }),
        createCodOrder({
          customer: { name: 'Aarav', phone: '9876543210' },
          shippingAddress: baseAddress,
          items: [{ productId: prod._id.toString(), quantity: 2 }],
          idempotencyKey: key,
        }),
      ]);

      const fulfilled = results.filter((r) => r.status === 'fulfilled');
      expect(fulfilled.length).toBeGreaterThanOrEqual(1);
      expect(await Order.countDocuments()).toBe(1);
      expect((await Product.findById(prod._id))?.stock).toBe(3);
    });

    it('7, 8, 9, 10, 11, 12. Transactional cancellation, single restoration, terminal guards & post-commit emails', async () => {
      const emailConfirmSpy = vi
        .spyOn(emailService, 'sendOrderConfirmationEmail')
        .mockResolvedValue(undefined);
      const emailStatusSpy = vi
        .spyOn(emailService, 'sendOrderStatusEmail')
        .mockResolvedValue(undefined);
      vi.spyOn(emailService, 'sendAdminNewOrderEmail').mockResolvedValue(undefined);

      const { prod } = await seedCategoryAndProduct({ stock: 5 });
      const { order } = await createCodOrder({
        customer: { name: 'Aarav', phone: '9876543210', email: 'aarav@example.com' },
        shippingAddress: baseAddress,
        items: [{ productId: prod._id.toString(), quantity: 2 }],
      });

      // 12. Post-commit confirmation email called once
      expect(emailConfirmSpy).toHaveBeenCalledTimes(1);
      expect((await Product.findById(prod._id))?.stock).toBe(3);

      // 10. Invalid transition pending -> delivered rejected; stock unchanged
      await expect(updateOrderStatus(order._id.toString(), 'delivered')).rejects.toMatchObject({
        statusCode: 400,
      });
      expect((await Product.findById(prod._id))?.stock).toBe(3);
      expect(emailStatusSpy).not.toHaveBeenCalled();

      // 7 & 8. Concurrent cancellations restore stock EXACTLY ONCE
      const cancelResults = await Promise.allSettled([
        updateOrderStatus(order._id.toString(), 'cancelled', 'Cancel 1'),
        updateOrderStatus(order._id.toString(), 'cancelled', 'Cancel 2'),
      ]);
      expect(cancelResults.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      expect((await Product.findById(prod._id))?.stock).toBe(5);

      // Repeated cancellation rejected
      await expect(updateOrderStatus(order._id.toString(), 'cancelled')).rejects.toMatchObject({
        statusCode: 400,
      });
      expect((await Product.findById(prod._id))?.stock).toBe(5);

      // 9. Cancellation after delivery rejected
      const { order: order2 } = await createCodOrder({
        customer: { name: 'Priya', phone: '9876543210' },
        shippingAddress: baseAddress,
        items: [{ productId: prod._id.toString(), quantity: 1 }],
      });
      await updateOrderStatus(order2._id.toString(), 'confirmed');
      await updateOrderStatus(order2._id.toString(), 'preparing');
      await updateOrderStatus(order2._id.toString(), 'out_for_delivery');
      await updateOrderStatus(order2._id.toString(), 'delivered');

      await expect(updateOrderStatus(order2._id.toString(), 'cancelled')).rejects.toMatchObject({
        statusCode: 400,
      });
      expect((await Product.findById(prod._id))?.stock).toBe(4);
    });
  });

  describe('Product Archival & RBAC (9 Scenarios)', () => {
    it('1-9. Archives safely, preserves historical orders & custom requests, and enforces owner RBAC', async () => {
      const cloudinarySpy = vi
        .spyOn(uploadService, 'deleteCloudinaryImage')
        .mockResolvedValue(undefined);

      const { prod } = await seedCategoryAndProduct({ stock: 10 });
      const { order } = await createCodOrder({
        customer: { name: 'Aarav', phone: '9876543210' },
        shippingAddress: {
          line1: 'Nemji Market',
          city: 'Ranoli',
          state: 'Rajasthan',
          pincode: '332403',
        },
        items: [{ productId: prod._id.toString(), quantity: 1 }],
      });

      const customReq = await CustomRequest.create({
        requestNumber: 'CR-2027-100001',
        customerName: 'Aarav',
        phone: '9876543210',
        product: prod._id,
        giftType: 'Custom Mug',
        description: 'Add gold border',
      });

      // 1 & 7. Archiving sets isActive=false and preserves images
      const archived = await archiveProduct(prod._id.toString());
      expect(archived.isActive).toBe(false);
      expect(archived.images).toHaveLength(1);
      expect(cloudinarySpy).not.toHaveBeenCalled();

      // 2. Hidden from public listings
      const publicList = await listProducts({ page: 1, limit: 12, includeInactive: false });
      expect(publicList.items.find((i) => i._id.toString() === prod._id.toString())).toBeUndefined();

      // 3. Cannot be purchased
      await expect(
        createCodOrder({
          customer: { name: 'Buyer', phone: '9876543210' },
          shippingAddress: {
            line1: 'Nemji Market',
            city: 'Ranoli',
            state: 'Rajasthan',
            pincode: '332403',
          },
          items: [{ productId: prod._id.toString(), quantity: 1 }],
        })
      ).rejects.toMatchObject({ statusCode: 400 });

      // 4, 5, 6. Historical order snapshots & references remain intact
      const populatedOrder = await Order.findById(order._id).populate('items.product');
      expect(populatedOrder?.items[0]?.nameSnapshot).toBe('Custom Ceramic Mug');
      expect(populatedOrder?.items[0]?.product).toBeTruthy();

      const populatedCr = await CustomRequest.findById(customReq._id).populate('product');
      expect(populatedCr?.product).toBeTruthy();

      // 8. Reactivation makes product available again
      const restored = await restoreProduct(prod._id.toString());
      expect(restored.isActive).toBe(true);
      const publicAfterRestore = await listProducts({ page: 1, limit: 12, includeInactive: false });
      expect(
        publicAfterRestore.items.find((i) => i._id.toString() === prod._id.toString())
      ).toBeDefined();

      // 9. Manager cannot perform owner-only action
      const next = vi.fn() as unknown as NextFunction;
      requireRole(ADMIN_ROLES.OWNER)(
        { admin: { sub: 'm1', email: 'm@g.in', role: ADMIN_ROLES.MANAGER, tokenVersion: 0 } } as Request,
        {} as Response,
        next
      );
      expect(next).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 403 }));
    });
  });

  describe('OTP Atomicity & Concurrency (12 Scenarios)', () => {
    it('1-12. Atomic single-use OTP, concurrent race protection, attempt lockout & session revocation', async () => {
      const oldHash = await bcrypt.hash('OldPass123!', 10);
      const admin = await AdminUser.create({
        name: 'Owner',
        email: 'owner@giftandmore.in',
        passwordHash: oldHash,
        role: ADMIN_ROLES.OWNER,
        isActive: true,
        tokenVersion: 1,
      });

      const otp = '778899';
      const otpHash = crypto.createHash('sha256').update(otp).digest('hex');

      await AdminUser.findByIdAndUpdate(admin._id, {
        $set: {
          resetPasswordTokenHash: otpHash,
          resetPasswordExpiresAt: new Date(Date.now() + 60_000),
          resetOtpAttempts: 0,
        },
      });

      // 5. Two simultaneous valid OTP requests -> EXACTLY ONE succeeds
      const race = await Promise.allSettled([
        resetAdminPassword('owner@giftandmore.in', otp, 'NewPass123!'),
        resetAdminPassword('owner@giftandmore.in', otp, 'OtherPass123!'),
      ]);
      expect(race.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      expect(race.filter((r) => r.status === 'rejected')).toHaveLength(1);

      // 4. OTP cannot be reused
      await expect(
        resetAdminPassword('owner@giftandmore.in', otp, 'ThirdPass123!')
      ).rejects.toMatchObject({ statusCode: 400 });

      // 8 & 9. tokenVersion incremented and old JWT rejected
      const updatedAdmin = await AdminUser.findById(admin._id);
      expect(updatedAdmin?.tokenVersion).toBe(2);

      const oldJwt = signAdminToken({
        sub: admin._id.toString(),
        email: admin.email,
        role: ADMIN_ROLES.OWNER,
        tokenVersion: 1,
      });
      const next = vi.fn() as unknown as NextFunction;
      await authenticateAdmin(
        { cookies: { giftmore_admin_token: oldJwt } } as unknown as Request,
        {} as Response,
        next
      );
      expect(next).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 401 }));

      // 6, 7, 11. Failed attempt counters increase atomically and invalidate OTP at 5 tries
      const otp2Hash = crypto.createHash('sha256').update('112233').digest('hex');
      await AdminUser.findByIdAndUpdate(admin._id, {
        $set: {
          resetPasswordTokenHash: otp2Hash,
          resetPasswordExpiresAt: new Date(Date.now() + 60_000),
          resetOtpAttempts: 0,
        },
      });

      await Promise.allSettled(
        Array.from({ length: 5 }).map(() =>
          resetAdminPassword('owner@giftandmore.in', '000000', 'ShouldFail123!')
        )
      );

      // Even correct OTP now fails because 5 failed attempts invalidated it
      await expect(
        resetAdminPassword('owner@giftandmore.in', '112233', 'ShouldFail123!')
      ).rejects.toMatchObject({ statusCode: 400 });

      // 10. Failed email delivery rolls back OTP
      vi.spyOn(emailService, 'isEmailProviderConfigured').mockReturnValue(true);
      vi.spyOn(emailService, 'sendAdminPasswordResetOtpEmail').mockRejectedValue(
        new Error('SMTP down')
      );
      await expect(requestAdminPasswordReset('owner@giftandmore.in')).rejects.toMatchObject({
        statusCode: 500,
      });
      const afterEmailFail = await AdminUser.findById(admin._id).select('+resetPasswordTokenHash');
      expect(afterEmailFail?.resetPasswordTokenHash).toBeUndefined();

      // 12. Inactive admin cannot reset password
      await AdminUser.findByIdAndUpdate(admin._id, {
        isActive: false,
        resetPasswordTokenHash: otp2Hash,
        resetPasswordExpiresAt: new Date(Date.now() + 60_000),
        resetOtpAttempts: 0,
      });
      await expect(
        resetAdminPassword('owner@giftandmore.in', '112233', 'Inactive123!')
      ).rejects.toMatchObject({ statusCode: 400 });
    });
  });
});
