import { Request, Response } from 'express';
import { HTTP_STATUS } from '../constants/httpStatus';
import * as categoryService from '../services/category.service';
import { asyncHandler } from '../utils/asyncHandler';

export const getPublicCategories = asyncHandler(async (_req: Request, res: Response) => {
  const categories = await categoryService.listPublicCategories();
  res.status(HTTP_STATUS.OK).json({ success: true, data: categories });
});

export const getPublicCategoryBySlug = asyncHandler(async (req: Request, res: Response) => {
  const category = await categoryService.getCategoryBySlug(String(req.params.slug));
  res.status(HTTP_STATUS.OK).json({ success: true, data: category });
});

export const getAdminCategories = asyncHandler(async (_req: Request, res: Response) => {
  const categories = await categoryService.listAdminCategories();
  res.status(HTTP_STATUS.OK).json({ success: true, data: categories });
});

export const createCategory = asyncHandler(async (req: Request, res: Response) => {
  const category = await categoryService.createCategory(req.body);
  res.status(HTTP_STATUS.CREATED).json({
    success: true,
    message: 'Category created successfully',
    data: category,
  });
});

export const updateCategory = asyncHandler(async (req: Request, res: Response) => {
  const category = await categoryService.updateCategory(String(req.params.id), req.body);
  res.status(HTTP_STATUS.OK).json({
    success: true,
    message: 'Category updated successfully',
    data: category,
  });
});

export const deleteCategory = asyncHandler(async (req: Request, res: Response) => {
  await categoryService.deleteCategory(String(req.params.id));
  res.status(HTTP_STATUS.OK).json({
    success: true,
    message: 'Category deleted successfully',
    data: null,
  });
});
