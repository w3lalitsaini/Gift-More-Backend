import { Router } from 'express';
import * as settingsController from '../controllers/settings.controller';
import { authenticateAdmin } from '../middleware/auth.middleware';
import { validateRequest } from '../middleware/validate.middleware';
import { updateSettingsSchema } from '../validators/settings.validator';

export const publicSettingsRouter = Router();
publicSettingsRouter.get('/public', settingsController.getPublicSettings);

export const adminSettingsRouter = Router();
adminSettingsRouter.use(authenticateAdmin);
adminSettingsRouter.get('/', settingsController.getAdminSettings);
adminSettingsRouter.put(
  '/',
  validateRequest({ body: updateSettingsSchema }),
  settingsController.updateAdminSettings
);
