import { Request, Response } from 'express';
import { HTTP_STATUS } from '../constants/httpStatus';
import * as settingsService from '../services/settings.service';
import { asyncHandler } from '../utils/asyncHandler';

export const getPublicSettings = asyncHandler(async (_req: Request, res: Response) => {
  const settings = await settingsService.getPublicSettings();
  res.status(HTTP_STATUS.OK).json({ success: true, data: settings });
});

export const getAdminSettings = asyncHandler(async (_req: Request, res: Response) => {
  const settings = await settingsService.getOrCreateSettings();
  res.status(HTTP_STATUS.OK).json({ success: true, data: settings });
});

export const updateAdminSettings = asyncHandler(async (req: Request, res: Response) => {
  const settings = await settingsService.updateStoreSettings(req.body);
  res.status(HTTP_STATUS.OK).json({
    success: true,
    message: 'Store settings updated successfully',
    data: settings,
  });
});
