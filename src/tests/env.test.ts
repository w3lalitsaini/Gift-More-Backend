import { describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  process.env.NODE_ENV = 'test';
  process.env.MONGODB_URI = 'mongodb://localhost:27017/gift_and_more_test';
  process.env.JWT_SECRET = 'unit_test_secret_at_least_32_characters_long';
  process.env.CLIENT_URL = 'http://localhost:5173';
});

import { portSchema } from '../config/env';

describe('Environment PORT validation (Render compatibility)', () => {
  it('defaults to 10000 when PORT is undefined, null, empty, or whitespace', () => {
    for (const raw of [undefined, null, '', '   ', '\t\n ']) {
      const result = portSchema.safeParse(raw);
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data).toBe(10000);
      }
    }
  });

  it('preserves valid supplied PORT values (string or number)', () => {
    expect(portSchema.parse('5000')).toBe(5000);
    expect(portSchema.parse('10000')).toBe(10000);
    expect(portSchema.parse(' 8080 ')).toBe(8080);
    expect(portSchema.parse(3000)).toBe(3000);
  });

  it('rejects non-numeric, zero, negative, non-integer, and out-of-range ports', () => {
    const invalidInputs = ['0', 0, '-1', '-5000', -10, '5000.5', 3000.25, 'abc', '5000abc', 'Infinity', NaN, '70000'];
    for (const raw of invalidInputs) {
      const result = portSchema.safeParse(raw);
      expect(result.success).toBe(false);
    }
  });
});
