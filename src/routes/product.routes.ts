import { Router } from 'express';
import * as productController from '../controllers/product.controller';
import { ADMIN_ROLES } from '../constants/roles';
import { authenticateAdmin, requireRole } from '../middleware/auth.middleware';
import { validateRequest } from '../middleware/validate.middleware';
import { mongoIdParamSchema, slugParamSchema } from '../validators/category.validator';
import {
  createProductSchema,
  listProductsQuerySchema,
  updateProductSchema,
  updateStockSchema,
  validateCartSchema,
} from '../validators/product.validator';

export const publicProductRouter = Router();
publicProductRouter.get(
  '/',
  validateRequest({ query: listProductsQuerySchema }),
  productController.getPublicProducts
);
publicProductRouter.post(
  '/validate-cart',
  validateRequest({ body: validateCartSchema }),
  productController.validateCart
);
publicProductRouter.get(
  '/:slug',
  validateRequest({ params: slugParamSchema }),
  productController.getPublicProductBySlug
);

export const adminProductRouter = Router();
adminProductRouter.use(authenticateAdmin);
adminProductRouter.get(
  '/',
  validateRequest({ query: listProductsQuerySchema }),
  productController.getAdminProducts
);
adminProductRouter.post(
  '/',
  validateRequest({ body: createProductSchema }),
  productController.createProduct
);
adminProductRouter.put(
  '/:id',
  validateRequest({ params: mongoIdParamSchema, body: updateProductSchema }),
  productController.updateProduct
);
adminProductRouter.patch(
  '/:id/stock',
  validateRequest({ params: mongoIdParamSchema, body: updateStockSchema }),
  productController.updateProductStock
);
adminProductRouter.patch(
  '/:id/archive',
  requireRole(ADMIN_ROLES.OWNER),
  validateRequest({ params: mongoIdParamSchema }),
  productController.deleteProduct
);
adminProductRouter.patch(
  '/:id/restore',
  requireRole(ADMIN_ROLES.OWNER),
  validateRequest({ params: mongoIdParamSchema }),
  productController.restoreProduct
);
adminProductRouter.delete(
  '/:id',
  requireRole(ADMIN_ROLES.OWNER),
  validateRequest({ params: mongoIdParamSchema }),
  productController.deleteProduct
);
