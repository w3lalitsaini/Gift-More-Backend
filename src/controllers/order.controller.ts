import { Request, Response } from 'express';
import { HTTP_STATUS } from '../constants/httpStatus';
import { OrderStatus } from '../constants/orderStatus';
import * as orderService from '../services/order.service';
import { asyncHandler } from '../utils/asyncHandler';

export const createOrder = asyncHandler(async (req: Request, res: Response) => {
  const result = await orderService.createCodOrder(req.body);
  res.status(HTTP_STATUS.CREATED).json({
    success: true,
    message: 'Order placed successfully',
    data: result,
  });
});

export const trackOrder = asyncHandler(async (req: Request, res: Response) => {
  const { orderNumber, phone } = req.body as { orderNumber: string; phone: string };
  const order = await orderService.trackCustomerOrder(orderNumber, phone);
  res.status(HTTP_STATUS.OK).json({
    success: true,
    data: order,
  });
});

export const getAdminOrders = asyncHandler(async (req: Request, res: Response) => {
  const { status, search, page, limit } = req.query as unknown as {
    status?: string;
    search?: string;
    page: number;
    limit: number;
  };
  const result = await orderService.listAdminOrders({ status, search, page, limit });
  res.status(HTTP_STATUS.OK).json({ success: true, data: result });
});

export const getAdminOrderById = asyncHandler(async (req: Request, res: Response) => {
  const order = await orderService.getAdminOrderById(String(req.params.id));
  res.status(HTTP_STATUS.OK).json({ success: true, data: order });
});

export const updateAdminOrderStatus = asyncHandler(async (req: Request, res: Response) => {
  const { status, note, adminNote } = req.body as {
    status: OrderStatus;
    note?: string;
    adminNote?: string;
  };
  const order = await orderService.updateOrderStatus(
    String(req.params.id),
    status,
    note,
    adminNote
  );
  res.status(HTTP_STATUS.OK).json({
    success: true,
    message: 'Order status updated successfully',
    data: order,
  });
});
