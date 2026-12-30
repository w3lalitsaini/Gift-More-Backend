import { Router } from 'express';
import * as productController from '../controllers/product.controller';
import { authenticateAdmin } from '../middleware/auth.middleware';
import { validateRequest } from '../middleware/validate.middleware';
import { mongoIdParamSchema, slugParamSchema } from '../validators/category.validator';
import {
  createProductSchema,
  listProductsQuerySchema,
  updateProductSchema,
  updateStockSchema,
} from '../validators/product.validator';

export const publicProductRouter = Router();
publicProductRouter.get(
  '/',
  validateRequest({ query: listProductsQuerySchema }),
  productController.getPublicProducts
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
adminProductRouter.delete(
  '/:id',
  validateRequest({ params: mongoIdParamSchema }),
  productController.deleteProduct
);
