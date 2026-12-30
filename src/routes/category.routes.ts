import { Router } from 'express';
import * as categoryController from '../controllers/category.controller';
import { authenticateAdmin } from '../middleware/auth.middleware';
import { validateRequest } from '../middleware/validate.middleware';
import {
  createCategorySchema,
  mongoIdParamSchema,
  slugParamSchema,
  updateCategorySchema,
} from '../validators/category.validator';

export const publicCategoryRouter = Router();
publicCategoryRouter.get('/', categoryController.getPublicCategories);
publicCategoryRouter.get(
  '/:slug',
  validateRequest({ params: slugParamSchema }),
  categoryController.getPublicCategoryBySlug
);

export const adminCategoryRouter = Router();
adminCategoryRouter.use(authenticateAdmin);
adminCategoryRouter.get('/', categoryController.getAdminCategories);
adminCategoryRouter.post(
  '/',
  validateRequest({ body: createCategorySchema }),
  categoryController.createCategory
);
adminCategoryRouter.put(
  '/:id',
  validateRequest({ params: mongoIdParamSchema, body: updateCategorySchema }),
  categoryController.updateCategory
);
adminCategoryRouter.delete(
  '/:id',
  validateRequest({ params: mongoIdParamSchema }),
  categoryController.deleteCategory
);
