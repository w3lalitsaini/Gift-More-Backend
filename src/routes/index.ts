import { Router } from 'express';
import { HTTP_STATUS } from '../constants/httpStatus';
import analyticsRouter from './analytics.routes';
import authRouter from './auth.routes';
import { adminCategoryRouter, publicCategoryRouter } from './category.routes';
import { adminCustomRequestRouter, publicCustomRequestRouter } from './customRequest.routes';
import { adminOrderRouter, publicOrderRouter } from './order.routes';
import { adminProductRouter, publicProductRouter } from './product.routes';
import { adminSettingsRouter, publicSettingsRouter } from './settings.routes';
import uploadRouter from './upload.routes';

const router = Router();

router.get('/health', (_req, res) => {
  res.status(HTTP_STATUS.OK).json({
    success: true,
    data: {
      status: 'ok',
      service: 'Gift & more API',
      timestamp: new Date().toISOString(),
    },
  });
});

// Auth & Uploads
router.use('/auth', authRouter);
router.use('/upload', uploadRouter);

// Public Storefront Routes
router.use('/categories', publicCategoryRouter);
router.use('/products', publicProductRouter);
router.use('/orders', publicOrderRouter);
router.use('/custom-requests', publicCustomRequestRouter);
router.use('/settings', publicSettingsRouter);

// Protected Admin Routes
router.use('/admin', analyticsRouter);
router.use('/admin/categories', adminCategoryRouter);
router.use('/admin/products', adminProductRouter);
router.use('/admin/orders', adminOrderRouter);
router.use('/admin/custom-requests', adminCustomRequestRouter);
router.use('/admin/settings', adminSettingsRouter);

export default router;
