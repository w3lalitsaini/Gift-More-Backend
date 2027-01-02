import bcrypt from 'bcryptjs';
import type { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';
import { beforeEach, describe, expect, it, vi } from 'vitest';

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = 'mongodb://localhost:27017/gift_and_more_test';
process.env.JWT_SECRET = 'vitest_secret_at_least_32_characters_long_12345';
process.env.CLIENT_URL = 'http://localhost:5173';

function mockMongooseSession() {
  const session = {
    withTransaction: vi.fn(async (fn: () => Promise<void>) => {
      await fn();
    }),
    endSession: vi.fn().mockResolvedValue(undefined),
  };
  vi.spyOn(mongoose, 'startSession').mockResolvedValue(session as never);
  return session;
}

function makeQueryMock<T>(resolvedValue: T) {
  return {
    select: vi.fn().mockResolvedValue(resolvedValue),
    session: vi.fn().mockResolvedValue(resolvedValue),
  };
}

describe('P1/P2 Security & Business Logic Suite (Unit Tests)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('1 & 2. Admin login succeeds with valid password and fails with invalid password', async () => {
    const { AdminUser } = await import('../models/AdminUser.model');
    const { loginAdmin } = await import('../services/auth.service');

    const passwordHash = await bcrypt.hash('CorrectPass123!', 10);
    const saveMock = vi.fn().mockResolvedValue(undefined);

    vi.spyOn(AdminUser, 'findOne').mockReturnValue({
      select: vi.fn().mockResolvedValue({
        _id: { toString: () => 'admin-1' },
        name: 'Owner',
        email: 'owner@giftandmore.in',
        passwordHash,
        role: 'owner',
        isActive: true,
        tokenVersion: 2,
        save: saveMock,
      }),
    } as never);

    const ok = await loginAdmin('owner@giftandmore.in', 'CorrectPass123!');
    expect(ok.admin.email).toBe('owner@giftandmore.in');
    expect(ok.token).toBeTruthy();
    expect(saveMock).toHaveBeenCalledTimes(1);

    await expect(loginAdmin('owner@giftandmore.in', 'WrongPass!')).rejects.toMatchObject({
      statusCode: 401,
    });
  });

  it('3. Forgot-password for unknown account completes silently without leaking existence', async () => {
    const { env } = await import('../config/env');
    const prevBrevo = env.BREVO_API_KEY;
    env.BREVO_API_KEY = 'xkeysib-test-key';

    const { AdminUser } = await import('../models/AdminUser.model');
    const { requestAdminPasswordReset } = await import('../services/auth.service');

    vi.spyOn(AdminUser, 'findOne').mockReturnValue({
      select: vi.fn().mockResolvedValue(null),
    } as never);

    await expect(requestAdminPasswordReset('unknown@example.com')).resolves.toBeUndefined();
    env.BREVO_API_KEY = prevBrevo;
  });

  it('4, 5, 6, 7, 8. Atomic OTP verification: valid, incorrect, expired, attempt limit, single-use', async () => {
    const { AdminUser } = await import('../models/AdminUser.model');
    const { resetAdminPassword } = await import('../services/auth.service');

    const validOtp = '654321';
    const findOneAndUpdateSpy = vi.spyOn(AdminUser, 'findOneAndUpdate');
    const updateOneSpy = vi.spyOn(AdminUser, 'updateOne').mockResolvedValue({} as never);

    // 5. Incorrect OTP -> consumed=null, failedAttemptDoc returns attempts=4
    findOneAndUpdateSpy
      .mockResolvedValueOnce(null as never)
      .mockReturnValueOnce({ select: vi.fn().mockResolvedValue({ _id: 'a1', resetOtpAttempts: 4 }) } as never);

    await expect(
      resetAdminPassword('owner@giftandmore.in', '000000', 'NewStrongPass123!')
    ).rejects.toMatchObject({ statusCode: 400 });

    // 7. 5th failed attempt -> invalidates OTP via updateOne
    findOneAndUpdateSpy
      .mockResolvedValueOnce(null as never)
      .mockReturnValueOnce({ select: vi.fn().mockResolvedValue({ _id: 'a1', resetOtpAttempts: 5 }) } as never);

    await expect(
      resetAdminPassword('owner@giftandmore.in', '000000', 'NewStrongPass123!')
    ).rejects.toMatchObject({ statusCode: 400 });
    expect(updateOneSpy).toHaveBeenCalledTimes(1);

    // 4. Valid OTP -> consumed returns updated admin
    findOneAndUpdateSpy.mockResolvedValueOnce({ _id: 'a1', tokenVersion: 2 } as never);
    await expect(
      resetAdminPassword('owner@giftandmore.in', validOtp, 'NewStrongPass123!')
    ).resolves.toBeUndefined();

    // 6 & 8. Reused/expired OTP -> consumed=null, failedAttemptDoc=null
    findOneAndUpdateSpy
      .mockResolvedValueOnce(null as never)
      .mockReturnValueOnce({ select: vi.fn().mockResolvedValue(null) } as never);
    await expect(
      resetAdminPassword('owner@giftandmore.in', validOtp, 'AnotherPass123!')
    ).rejects.toMatchObject({ statusCode: 400 });
  });

  it('9. Existing JWT session is invalidated when tokenVersion increments after password reset', async () => {
    const { AdminUser } = await import('../models/AdminUser.model');
    const { signAdminToken } = await import('../utils/jwt');
    const { authenticateAdmin } = await import('../middleware/auth.middleware');

    const oldToken = signAdminToken({
      sub: 'admin-1',
      email: 'owner@giftandmore.in',
      role: 'owner',
      tokenVersion: 1,
    });

    vi.spyOn(AdminUser, 'findById').mockReturnValue({
      select: vi.fn().mockResolvedValue({
        _id: { toString: () => 'admin-1' },
        email: 'owner@giftandmore.in',
        role: 'owner',
        isActive: true,
        tokenVersion: 2,
      }),
    } as never);

    const req = { cookies: { giftmore_admin_token: oldToken } } as unknown as Request;
    const next = vi.fn() as unknown as NextFunction;

    await authenticateAdmin(req, {} as Response, next);
    expect(next).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 401 }));
  });

  it('10 & 11. Email provider unavailable or delivery failure throws and rolls back OTP', async () => {
    const { env } = await import('../config/env');
    const prevBrevo = env.BREVO_API_KEY;
    const prevSmtpUser = env.SMTP_USER;
    const prevSmtpPass = env.SMTP_PASSWORD;

    env.BREVO_API_KEY = '';
    env.SMTP_USER = '';
    env.SMTP_PASSWORD = '';

    const { requestAdminPasswordReset } = await import('../services/auth.service');
    await expect(requestAdminPasswordReset('owner@giftandmore.in')).rejects.toMatchObject({
      statusCode: 500,
    });

    // Delivery failure rolls back OTP via findByIdAndUpdate
    env.BREVO_API_KEY = 'xkeysib-test-key';
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 502, text: async () => 'Down' }));

    const { AdminUser } = await import('../models/AdminUser.model');
    vi.spyOn(AdminUser, 'findOne').mockReturnValue({
      select: vi.fn().mockResolvedValue({
        _id: 'a1',
        name: 'Owner',
        email: 'owner@giftandmore.in',
      }),
    } as never);
    const updateSpy = vi.spyOn(AdminUser, 'findByIdAndUpdate').mockResolvedValue({} as never);

    await expect(requestAdminPasswordReset('owner@giftandmore.in')).rejects.toMatchObject({
      statusCode: 500,
    });
    expect(updateSpy).toHaveBeenCalledTimes(2);

    vi.unstubAllGlobals();
    env.BREVO_API_KEY = prevBrevo;
    env.SMTP_USER = prevSmtpUser;
    env.SMTP_PASSWORD = prevSmtpPass;
  });

  it('12, 13, 14, 15, 16. Order status transitions and single stock restoration in transaction', async () => {
    mockMongooseSession();
    const { Order } = await import('../models/Order.model');
    const { Product } = await import('../models/Product.model');
    const { updateOrderStatus } = await import('../services/order.service');

    const existingOrder = {
      _id: 'ord-1',
      orderNumber: 'GM-2027-100001',
      status: 'preparing',
      customer: { name: 'Aarav', phone: '9876543210' },
      items: [{ product: 'prod-1', nameSnapshot: 'Mug', quantity: 2 }],
    };

    vi.spyOn(Order, 'findById').mockReturnValue(makeQueryMock(existingOrder) as never);
    vi.spyOn(Order, 'findOneAndUpdate').mockResolvedValue({
      ...existingOrder,
      status: 'cancelled',
    } as never);
    const stockRestoreSpy = vi.spyOn(Product, 'findByIdAndUpdate').mockResolvedValue({} as never);

    const updated = await updateOrderStatus('ord-1', 'cancelled', 'Customer requested');
    expect(updated.status).toBe('cancelled');
    expect(stockRestoreSpy).toHaveBeenCalledTimes(1);

    // Cancelled -> confirmed rejected
    vi.spyOn(Order, 'findById').mockReturnValue(
      makeQueryMock({ ...existingOrder, status: 'cancelled' }) as never
    );
    await expect(updateOrderStatus('ord-1', 'confirmed')).rejects.toMatchObject({
      statusCode: 400,
    });

    // Delivered -> cancelled rejected
    vi.spyOn(Order, 'findById').mockReturnValue(
      makeQueryMock({ ...existingOrder, status: 'delivered' }) as never
    );
    await expect(updateOrderStatus('ord-1', 'cancelled')).rejects.toMatchObject({
      statusCode: 400,
    });
  });

  it('17. Order creation aborts transaction cleanly on insufficient stock', async () => {
    const session = mockMongooseSession();
    const { Product } = await import('../models/Product.model');
    const { StoreSettings } = await import('../models/StoreSettings.model');
    const { createCodOrder } = await import('../services/order.service');

    vi.spyOn(StoreSettings, 'findOne').mockReturnValue(
      makeQueryMock({
        isStoreOpen: true,
        codEnabled: true,
        deliveryCharge: 50,
        freeDeliveryThreshold: 999,
        whatsappNumber: '+918233277125',
      }) as never
    );

    const p1 = {
      _id: { toString: () => 'p1' },
      name: 'Mug',
      pricingType: 'fixed',
      price: 299,
      stock: 5,
      isActive: true,
      isCustomizable: false,
      customizationFields: [],
      images: [],
    };
    const p2 = {
      _id: { toString: () => 'p2' },
      name: 'Frame',
      pricingType: 'fixed',
      price: 499,
      stock: 0,
      isActive: true,
      isCustomizable: false,
      customizationFields: [],
      images: [],
    };

    vi.spyOn(Product, 'findById')
      .mockReturnValueOnce(makeQueryMock(p1) as never)
      .mockReturnValueOnce(makeQueryMock(p2) as never);

    vi.spyOn(Product, 'findOneAndUpdate')
      .mockResolvedValueOnce(p1 as never)
      .mockResolvedValueOnce(null as never);

    await expect(
      createCodOrder({
        customer: { name: 'Aarav', phone: '9876543210' },
        shippingAddress: {
          line1: 'Nemji Market',
          city: 'Ranoli',
          state: 'Rajasthan',
          pincode: '332403',
        },
        items: [
          { productId: 'p1', quantity: 2 },
          { productId: 'p2', quantity: 1 },
        ],
      })
    ).rejects.toMatchObject({ statusCode: 409 });

    expect(session.endSession).toHaveBeenCalledTimes(1);
  });

  it('18. Public tracking DTO excludes sensitive customer PII', async () => {
    const { Order } = await import('../models/Order.model');
    const { trackCustomerOrder } = await import('../services/order.service');

    vi.spyOn(Order, 'findOne').mockReturnValue({
      lean: vi.fn().mockResolvedValue({
        _id: 'internal-id',
        orderNumber: 'GM-2027-100001',
        status: 'confirmed',
        createdAt: new Date('2027-01-01T00:00:00Z'),
        customer: {
          name: 'Priya',
          phone: '9876543210',
          email: 'secret@example.com',
          whatsapp: '9876543210',
        },
        shippingAddress: {
          line1: '123 Secret Street',
          city: 'Ranoli',
          state: 'Rajasthan',
          pincode: '332403',
        },
        items: [{ nameSnapshot: 'Custom Mug', quantity: 1, lineTotal: 299 }],
        subtotal: 299,
        deliveryCharge: 50,
        totalAmount: 349,
        statusHistory: [{ status: 'pending', note: 'Placed', updatedAt: new Date() }],
        adminNote: 'Internal VIP note',
      }),
    } as never);

    const dto = await trackCustomerOrder('gm-2027-100001', '9876543210');
    expect(dto.orderNumber).toBe('GM-2027-100001');
    expect(dto.totalAmount).toBe(349);
    expect((dto as unknown as Record<string, unknown>).customer).toBeUndefined();
    expect((dto as unknown as Record<string, unknown>).shippingAddress).toBeUndefined();
    expect((dto as unknown as Record<string, unknown>).adminNote).toBeUndefined();
    expect((dto as unknown as Record<string, unknown>)._id).toBeUndefined();
  });

  it('19. Email HTML templates escape dynamic values and reject unsafe URLs', async () => {
    const { buildOrderConfirmationEmailHtml } = await import('../services/email.service');
    const html = buildOrderConfirmationEmailHtml({
      customerName: '<script>alert(1)</script>',
      orderNumber: 'GM-1',
      totalAmount: 299,
      items: [{ nameSnapshot: '<img src=x onerror=alert(2)>', quantity: 1, lineTotal: 299 }],
      whatsappUrl: 'javascript:alert(3)',
    });

    expect(html).not.toContain('<script>');
    expect(html).not.toContain('<img src=x');
    expect(html).not.toContain('javascript:alert');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).toContain('https://wa.me/918233277125');
  });
});
