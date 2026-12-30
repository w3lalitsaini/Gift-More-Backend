import { Request, Response } from 'express';
import { HTTP_STATUS } from '../constants/httpStatus';
import * as analyticsService from '../services/analytics.service';
import { asyncHandler } from '../utils/asyncHandler';

export const getDashboardAnalytics = asyncHandler(async (_req: Request, res: Response) => {
  const analytics = await analyticsService.getDashboardAnalytics();
  res.status(HTTP_STATUS.OK).json({ success: true, data: analytics });
});

export const getCustomers = asyncHandler(async (_req: Request, res: Response) => {
  const customers = await analyticsService.getAggregatedCustomers();
  res.status(HTTP_STATUS.OK).json({ success: true, data: customers });
});
