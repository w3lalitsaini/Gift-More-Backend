import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Application } from 'express';

let app: Application;

beforeAll(async () => {
  process.env.NODE_ENV = 'test';
  process.env.MONGODB_URI = 'mongodb://localhost:27017/gift_and_more_test';
  process.env.JWT_SECRET = 'vitest_secret_at_least_32_characters_long_12345';
  process.env.CLIENT_URL = 'http://localhost:5173';

  const { createApp } = await import('../app');
  app = createApp();
});

describe('Gift & more Backend API & Security', () => {
  it('GET /api/v1/health returns 200 ok', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('ok');
  });

  it('GET /api/v1/admin/analytics rejects unauthenticated requests with 401', async () => {
    const res = await request(app).get('/api/v1/admin/analytics');
    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  it('POST /api/v1/orders returns 400 on invalid payload', async () => {
    const res = await request(app)
      .post('/api/v1/orders')
      .send({ customer: { name: 'A' } });
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(Array.isArray(res.body.errors)).toBe(true);
  });

  it('POST /api/v1/orders returns 400 on malformed JSON', async () => {
    const res = await request(app)
      .post('/api/v1/orders')
      .set('Content-Type', 'application/json')
      .send('{bad-json');
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });

  it('POST /api/v1/products/validate-cart rejects empty items array with 400', async () => {
    const res = await request(app).post('/api/v1/products/validate-cart').send({ items: [] });
    expect(res.status).toBe(400);
  });

  it('blocks cross-origin mutating admin requests with 403 when cookie is present', async () => {
    const res = await request(app)
      .put('/api/v1/admin/settings')
      .set('Cookie', 'giftmore_admin_token=fake_token')
      .set('Origin', 'https://attacker.example.com')
      .send({ storeName: 'Compromised' });
    expect(res.status).toBe(403);
  });

  it('enforces valid order status transitions and terminal states', async () => {
    const { ALLOWED_ORDER_TRANSITIONS, ORDER_STATUS } = await import('../constants/orderStatus');
    expect(ALLOWED_ORDER_TRANSITIONS[ORDER_STATUS.DELIVERED]).toEqual([]);
    expect(ALLOWED_ORDER_TRANSITIONS[ORDER_STATUS.CANCELLED]).toEqual([]);
    expect(ALLOWED_ORDER_TRANSITIONS[ORDER_STATUS.PENDING]).toContain(ORDER_STATUS.CANCELLED);
    expect(ALLOWED_ORDER_TRANSITIONS[ORDER_STATUS.OUT_FOR_DELIVERY]).toContain(
      ORDER_STATUS.DELIVERED
    );
  });

  it('rejects non-image buffers via magic-byte verification', async () => {
    const { uploadImageBuffer } = await import('../services/upload.service');
    await expect(
      uploadImageBuffer(Buffer.from('plain text masquerading as png'), 'gift_and_more/products')
    ).rejects.toMatchObject({ statusCode: 400 });
  });

  it('builds formatted WhatsApp order URL for +91 8233277125', async () => {
    const { buildOrderWhatsAppUrl } = await import('../utils/whatsapp');
    const url = buildOrderWhatsAppUrl({
      orderNumber: 'GM-2027-100001',
      customerName: 'Aarav',
      phone: '9876543210',
      address: 'Nemji Market, Ranoli',
      items: [{ name: 'Custom Mug', quantity: 1, lineTotal: 299 }],
      totalAmount: 349,
    });
    expect(url).toContain('https://wa.me/918233277125?text=');
    expect(decodeURIComponent(url)).toContain('GM-2027-100001');
  });
});
