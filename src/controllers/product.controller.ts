import { Request, Response } from 'express';
import { HTTP_STATUS } from '../constants/httpStatus';
import * as productService from '../services/product.service';
import { asyncHandler } from '../utils/asyncHandler';

export const getPublicProducts = asyncHandler(async (req: Request, res: Response) => {
  const query = req.query as unknown as productService.ProductQueryFilters;
  const result = await productService.listProducts({ ...query, includeInactive: false });
  res.status(HTTP_STATUS.OK).json({ success: true, data: result });
});

export const getPublicProductBySlug = asyncHandler(async (req: Request, res: Response) => {
  const product = await productService.getProductBySlug(String(req.params.slug));
  res.status(HTTP_STATUS.OK).json({ success: true, data: product });
});

export const getAdminProducts = asyncHandler(async (req: Request, res: Response) => {
  const query = req.query as unknown as productService.ProductQueryFilters;
  const result = await productService.listProducts({ ...query, includeInactive: true });
  res.status(HTTP_STATUS.OK).json({ success: true, data: result });
});

export const createProduct = asyncHandler(async (req: Request, res: Response) => {
  const product = await productService.createProduct(req.body);
  res.status(HTTP_STATUS.CREATED).json({
    success: true,
    message: 'Product created successfully',
    data: product,
  });
});

export const updateProduct = asyncHandler(async (req: Request, res: Response) => {
  const product = await productService.updateProduct(String(req.params.id), req.body);
  res.status(HTTP_STATUS.OK).json({
    success: true,
    message: 'Product updated successfully',
    data: product,
  });
});

export const updateProductStock = asyncHandler(async (req: Request, res: Response) => {
  const { stock } = req.body as { stock: number };
  const product = await productService.updateProductStock(String(req.params.id), stock);
  res.status(HTTP_STATUS.OK).json({
    success: true,
    message: 'Product stock updated successfully',
    data: product,
  });
});

export const deleteProduct = asyncHandler(async (req: Request, res: Response) => {
  const archived = await productService.archiveProduct(String(req.params.id));
  res.status(HTTP_STATUS.OK).json({
    success: true,
    message: 'Product archived successfully',
    data: archived,
  });
});

export const restoreProduct = asyncHandler(async (req: Request, res: Response) => {
  const restored = await productService.restoreProduct(String(req.params.id));
  res.status(HTTP_STATUS.OK).json({
    success: true,
    message: 'Product restored successfully',
    data: restored,
  });
});

export const validateCart = asyncHandler(async (req: Request, res: Response) => {
  const { items } = req.body as { items: Array<{ productId: string; quantity: number }> };
  const validated = await productService.validateCartItems(items);
  res.status(HTTP_STATUS.OK).json({
    success: true,
    data: validated,
  });
});
