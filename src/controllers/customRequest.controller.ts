import { Request, Response } from 'express';
import { HTTP_STATUS } from '../constants/httpStatus';
import { CustomRequestStatus } from '../constants/orderStatus';
import * as customRequestService from '../services/customRequest.service';
import { asyncHandler } from '../utils/asyncHandler';

export const createCustomRequest = asyncHandler(async (req: Request, res: Response) => {
  const created = await customRequestService.createCustomRequest(req.body);
  res.status(HTTP_STATUS.CREATED).json({
    success: true,
    message: 'Custom gift request submitted successfully',
    data: created,
  });
});

export const getAdminCustomRequests = asyncHandler(async (req: Request, res: Response) => {
  const { status, page, limit } = req.query as unknown as {
    status?: string;
    page: number;
    limit: number;
  };
  const result = await customRequestService.listCustomRequests({ status, page, limit });
  res.status(HTTP_STATUS.OK).json({ success: true, data: result });
});

export const updateAdminCustomRequest = asyncHandler(async (req: Request, res: Response) => {
  const { status, quotedPrice, adminNotes } = req.body as {
    status?: CustomRequestStatus;
    quotedPrice?: number;
    adminNotes?: string;
  };
  const updated = await customRequestService.updateCustomRequest(String(req.params.id), {
    status,
    quotedPrice,
    adminNotes,
  });
  res.status(HTTP_STATUS.OK).json({
    success: true,
    message: 'Custom request updated successfully',
    data: updated,
  });
});
