import { Router } from 'express';
import * as authController from '../controllers/auth.controller';
import { authenticateAdmin } from '../middleware/auth.middleware';
import { authRateLimiter } from '../middleware/rateLimit.middleware';
import { validateRequest } from '../middleware/validate.middleware';
import { loginSchema } from '../validators/auth.validator';

const router = Router();

router.post(
  '/login',
  authRateLimiter,
  validateRequest({ body: loginSchema }),
  authController.login
);
router.post('/logout', authController.logout);
router.get('/me', authenticateAdmin, authController.me);

export default router;
