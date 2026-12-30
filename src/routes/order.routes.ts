import { Router } from 'express';
import * as orderController from '../controllers/order.controller';
import { authenticateAdmin } from '../middleware/auth.middleware';
import { publicWriteRateLimiter } from '../middleware/rateLimit.middleware';
import { validateRequest } from '../middleware/validate.middleware';
import { mongoIdParamSchema } from '../validators/category.validator';
import {
  createOrderSchema,
  listOrdersQuerySchema,
  trackOrderSchema,
  updateOrderStatusSchema,
} from '../validators/order.validator';

export const publicOrderRouter = Router();
publicOrderRouter.post(
  '/',
  publicWriteRateLimiter,
  validateRequest({ body: createOrderSchema }),
  orderController.createOrder
);
publicOrderRouter.post(
  '/track',
  publicWriteRateLimiter,
  validateRequest({ body: trackOrderSchema }),
  orderController.trackOrder
);

export const adminOrderRouter = Router();
adminOrderRouter.use(authenticateAdmin);
adminOrderRouter.get(
  '/',
  validateRequest({ query: listOrdersQuerySchema }),
  orderController.getAdminOrders
);
adminOrderRouter.get(
  '/:id',
  validateRequest({ params: mongoIdParamSchema }),
  orderController.getAdminOrderById
);
adminOrderRouter.patch(
  '/:id/status',
  validateRequest({ params: mongoIdParamSchema, body: updateOrderStatusSchema }),
  orderController.updateAdminOrderStatus
);
