import { Router } from 'express';
import * as customRequestController from '../controllers/customRequest.controller';
import { authenticateAdmin } from '../middleware/auth.middleware';
import { publicWriteRateLimiter } from '../middleware/rateLimit.middleware';
import { validateRequest } from '../middleware/validate.middleware';
import { mongoIdParamSchema } from '../validators/category.validator';
import {
  createCustomRequestSchema,
  listCustomRequestsQuerySchema,
  updateCustomRequestSchema,
} from '../validators/customRequest.validator';

export const publicCustomRequestRouter = Router();
publicCustomRequestRouter.post(
  '/',
  publicWriteRateLimiter,
  validateRequest({ body: createCustomRequestSchema }),
  customRequestController.createCustomRequest
);

export const adminCustomRequestRouter = Router();
adminCustomRequestRouter.use(authenticateAdmin);
adminCustomRequestRouter.get(
  '/',
  validateRequest({ query: listCustomRequestsQuerySchema }),
  customRequestController.getAdminCustomRequests
);
adminCustomRequestRouter.patch(
  '/:id',
  validateRequest({ params: mongoIdParamSchema, body: updateCustomRequestSchema }),
  customRequestController.updateAdminCustomRequest
);
