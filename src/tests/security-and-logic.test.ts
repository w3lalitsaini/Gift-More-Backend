import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import type { NextFunction, Request, Response } from 'express';
import { beforeEach, describe, expect, it, vi } from 'vitest';

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = 'mongodb://localhost:27017/gift_and_more_test';
process.env.JWT_SECRET = 'vitest_secret_at_least_32_characters_long_12345';
process.env.CLIENT_URL = 'http://localhost:5173';

describe('P1/P2 Security & Business Logic Suite (20 Scenarios)', () => {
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

  it('4, 5, 6, 7, 8. OTP verification: valid, incorrect, expired, attempt limit, single-use', async () => {
    const { AdminUser } = await import('../models/AdminUser.model');
    const { resetAdminPassword } = await import('../services/auth.service');

    const validOtp = '654321';
    const validHash = crypto.createHash('sha256').update(validOtp).digest('hex');

    const adminRecord = {
      email: 'owner@giftandmore.in',
      passwordHash: 'old',
      resetPasswordTokenHash: validHash as string | undefined,
      resetPasswordExpiresAt: new Date(Date.now() + 60_000) as Date | undefined,
      resetOtpAttempts: 3,
      resetOtpLastRequestedAt: new Date() as Date | undefined,
      tokenVersion: 1,
      save: vi.fn().mockResolvedValue(undefined),
    };

    // 5. Incorrect OTP (attempt 4)
    vi.spyOn(AdminUser, 'findOne').mockReturnValue({
      select: vi.fn().mockResolvedValue(adminRecord),
    } as never);
    await expect(
      resetAdminPassword('owner@giftandmore.in', '000000', 'NewStrongPass123!')
    ).rejects.toMatchObject({ statusCode: 400 });
    expect(adminRecord.resetOtpAttempts).toBe(4);
    expect(adminRecord.resetPasswordTokenHash).toBe(validHash);

    // 7. 5th failed attempt locks out / clears OTP
    await expect(
      resetAdminPassword('owner@giftandmore.in', '000000', 'NewStrongPass123!')
    ).rejects.toMatchObject({ statusCode: 400 });
    expect(adminRecord.resetPasswordTokenHash).toBeUndefined();

    // 4 & 8. Valid OTP succeeds once, clears OTP, increments tokenVersion
    adminRecord.resetPasswordTokenHash = validHash;
    adminRecord.resetPasswordExpiresAt = new Date(Date.now() + 60_000);
    adminRecord.resetOtpAttempts = 0;

    await resetAdminPassword('owner@giftandmore.in', validOtp, 'NewStrongPass123!');
    expect(adminRecord.tokenVersion).toBe(2);
    expect(adminRecord.resetPasswordTokenHash).toBeUndefined();

    // 8. Reusing same OTP fails
    await expect(
      resetAdminPassword('owner@giftandmore.in', validOtp, 'AnotherPass123!')
    ).rejects.toMatchObject({ statusCode: 400 });

    // 6. Expired OTP query returns null -> 400
    vi.spyOn(AdminUser, 'findOne').mockReturnValue({
      select: vi.fn().mockResolvedValue(null),
    } as never);
    await expect(
      resetAdminPassword('owner@giftandmore.in', validOtp, 'NewStrongPass123!')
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

    // Delivery failure rollback
    env.BREVO_API_KEY = 'xkeysib-test-key';
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 502, text: async () => 'Down' }));

    const { AdminUser } = await import('../models/AdminUser.model');

    const adminRecord = {
      name: 'Owner',
      email: 'owner@giftandmore.in',
      resetPasswordTokenHash: undefined as string | undefined,
      resetPasswordExpiresAt: undefined as Date | undefined,
      resetOtpAttempts: 0,
      resetOtpLastRequestedAt: undefined as Date | undefined,
      save: vi.fn().mockResolvedValue(undefined),
    };

    vi.spyOn(AdminUser, 'findOne').mockReturnValue({
      select: vi.fn().mockResolvedValue(adminRecord),
    } as never);

    await expect(requestAdminPasswordReset('owner@giftandmore.in')).rejects.toMatchObject({
      statusCode: 500,
    });
    expect(adminRecord.resetPasswordTokenHash).toBeUndefined();
    expect(adminRecord.save).toHaveBeenCalledTimes(2);

    vi.unstubAllGlobals();
    env.BREVO_API_KEY = prevBrevo;
    env.SMTP_USER = prevSmtpUser;
    env.SMTP_PASSWORD = prevSmtpPass;
  });

  it('12, 13, 14, 15, 16. Order status transitions and single stock restoration', async () => {
    const { Order } = await import('../models/Order.model');
    const { Product } = await import('../models/Product.model');
    const { updateOrderStatus } = await import('../services/order.service');

    // 12 & 16. Valid transition preparing -> cancelled restores stock exactly once
    const existingOrder = {
      _id: 'ord-1',
      orderNumber: 'GM-2027-100001',
      status: 'preparing',
      customer: { name: 'Aarav', phone: '9876543210' },
      items: [{ product: 'prod-1', quantity: 2 }],
    };

    vi.spyOn(Order, 'findById').mockResolvedValue(existingOrder as never);
    vi.spyOn(Order, 'findOneAndUpdate').mockResolvedValue({
      ...existingOrder,
      status: 'cancelled',
    } as never);
    const stockRestoreSpy = vi.spyOn(Product, 'findByIdAndUpdate').mockResolvedValue({} as never);

    const updated = await updateOrderStatus('ord-1', 'cancelled', 'Customer requested');
    expect(updated.status).toBe('cancelled');
    expect(stockRestoreSpy).toHaveBeenCalledTimes(1);
    expect(stockRestoreSpy).toHaveBeenCalledWith('prod-1', { $inc: { stock: 2 } });

    // 14. Repeated cancellation or cancelled -> confirmed rejected
    vi.spyOn(Order, 'findById').mockResolvedValue({
      ...existingOrder,
      status: 'cancelled',
    } as never);
    await expect(updateOrderStatus('ord-1', 'confirmed')).rejects.toMatchObject({
      statusCode: 400,
    });

    // 13 & 15. delivered -> cancelled rejected
    vi.spyOn(Order, 'findById').mockResolvedValue({
      ...existingOrder,
      status: 'delivered',
    } as never);
    await expect(updateOrderStatus('ord-1', 'cancelled')).rejects.toMatchObject({
      statusCode: 400,
    });
  });

  it('17. Stock rollback runs when order creation fails on a subsequent item', async () => {
    const { Product } = await import('../models/Product.model');
    const { StoreSettings } = await import('../models/StoreSettings.model');
    const { createCodOrder } = await import('../services/order.service');

    vi.spyOn(StoreSettings, 'findOne').mockResolvedValue({
      isStoreOpen: true,
      codEnabled: true,
      deliveryCharge: 50,
      freeDeliveryThreshold: 999,
      whatsappNumber: '+918233277125',
    } as never);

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
      .mockResolvedValueOnce(p1 as never)
      .mockResolvedValueOnce(p2 as never);

    vi.spyOn(Product, 'findOneAndUpdate')
      .mockResolvedValueOnce(p1 as never)
      .mockResolvedValueOnce(null as never);

    const rollbackSpy = vi.spyOn(Product, 'findByIdAndUpdate').mockResolvedValue({} as never);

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

    expect(rollbackSpy).toHaveBeenCalledWith('p1', { $inc: { stock: 2 } });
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
