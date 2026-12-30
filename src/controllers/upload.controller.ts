import { Request, Response } from 'express';
import { HTTP_STATUS } from '../constants/httpStatus';
import * as uploadService from '../services/upload.service';
import { AppError } from '../utils/AppError';
import { asyncHandler } from '../utils/asyncHandler';

export const uploadProductImage = asyncHandler(async (req: Request, res: Response) => {
  if (!req.file) {
    throw new AppError('Image file is required', HTTP_STATUS.BAD_REQUEST);
  }

  const uploaded = await uploadService.uploadImageBuffer(
    req.file.buffer,
    'gift_and_more/products'
  );

  res.status(HTTP_STATUS.CREATED).json({
    success: true,
    message: 'Image uploaded successfully',
    data: uploaded,
  });
});

export const uploadCustomReferenceImage = asyncHandler(async (req: Request, res: Response) => {
  if (!req.file) {
    throw new AppError('Reference image file is required', HTTP_STATUS.BAD_REQUEST);
  }

  const uploaded = await uploadService.uploadImageBuffer(
    req.file.buffer,
    'gift_and_more/custom-requests'
  );

  res.status(HTTP_STATUS.CREATED).json({
    success: true,
    message: 'Reference image uploaded successfully',
    data: uploaded,
  });
});

export const deleteImage = asyncHandler(async (req: Request, res: Response) => {
  const { publicId } = req.body as { publicId: string };
  await uploadService.deleteCloudinaryImage(publicId);

  res.status(HTTP_STATUS.OK).json({
    success: true,
    message: 'Image deleted successfully',
    data: null,
  });
});
