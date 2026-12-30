import { Router } from 'express';
import * as uploadController from '../controllers/upload.controller';
import { authenticateAdmin } from '../middleware/auth.middleware';
import { publicWriteRateLimiter } from '../middleware/rateLimit.middleware';
import { uploadImageMiddleware } from '../middleware/upload.middleware';
import { validateRequest } from '../middleware/validate.middleware';
import { deleteImageSchema } from '../validators/settings.validator';

const router = Router();

router.post(
  '/image',
  authenticateAdmin,
  uploadImageMiddleware.single('image'),
  uploadController.uploadProductImage
);

router.delete(
  '/image',
  authenticateAdmin,
  validateRequest({ body: deleteImageSchema }),
  uploadController.deleteImage
);

router.post(
  '/custom-reference',
  publicWriteRateLimiter,
  uploadImageMiddleware.single('image'),
  uploadController.uploadCustomReferenceImage
);

export default router;
