import { Router } from 'express';
import * as settingsController from '../controllers/settings.controller';
import { ADMIN_ROLES } from '../constants/roles';
import { authenticateAdmin, requireRole } from '../middleware/auth.middleware';
import { validateRequest } from '../middleware/validate.middleware';
import { updateSettingsSchema } from '../validators/settings.validator';

export const publicSettingsRouter = Router();
publicSettingsRouter.get('/public', settingsController.getPublicSettings);

export const adminSettingsRouter = Router();
adminSettingsRouter.use(authenticateAdmin);
adminSettingsRouter.get('/', settingsController.getAdminSettings);
adminSettingsRouter.put(
  '/',
  requireRole(ADMIN_ROLES.OWNER),
  validateRequest({ body: updateSettingsSchema }),
  settingsController.updateAdminSettings
);
