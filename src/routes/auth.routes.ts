import { Router } from 'express';
import * as authController from '../controllers/auth.controller';
import { authenticateAdmin } from '../middleware/auth.middleware';
import {
  authRateLimiter,
  forgotPasswordRateLimiter,
  otpVerifyRateLimiter,
} from '../middleware/rateLimit.middleware';
import { validateRequest } from '../middleware/validate.middleware';
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
} from '../validators/auth.validator';

const router = Router();

router.post(
  '/register',
  authRateLimiter,
  validateRequest({ body: registerSchema }),
  authController.register
);

router.post(
  '/login',
  authRateLimiter,
  validateRequest({ body: loginSchema }),
  authController.login
);
router.post('/logout', authController.logout);
router.get('/me', authenticateAdmin, authController.me);
router.post(
  '/forgot-password',
  forgotPasswordRateLimiter,
  validateRequest({ body: forgotPasswordSchema }),
  authController.forgotPassword
);
router.post(
  '/reset-password',
  otpVerifyRateLimiter,
  validateRequest({ body: resetPasswordSchema }),
  authController.resetPassword
);

export default router;
