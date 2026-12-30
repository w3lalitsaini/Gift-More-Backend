import { NextFunction, Request, Response } from 'express';
import { env } from '../config/env';
import { HTTP_STATUS } from '../constants/httpStatus';
import { AdminUser } from '../models/AdminUser.model';
import { AppError } from '../utils/AppError';
import { AdminJwtPayload, verifyAdminToken } from '../utils/jwt';

declare global {
  namespace Express {
    interface Request {
      admin?: AdminJwtPayload;
    }
  }
}

export async function authenticateAdmin(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const token = req.cookies?.[env.COOKIE_NAME] as string | undefined;

    if (!token) {
      throw new AppError('Authentication required', HTTP_STATUS.UNAUTHORIZED);
    }

    const decoded = verifyAdminToken(token);
    const admin = await AdminUser.findById(decoded.sub).select('isActive role email');

    if (!admin || !admin.isActive) {
      throw new AppError('Admin account is inactive or not found', HTTP_STATUS.UNAUTHORIZED);
    }

    req.admin = {
      sub: admin._id.toString(),
      email: admin.email,
      role: admin.role,
    };

    next();
  } catch (error) {
    if (error instanceof AppError) {
      next(error);
      return;
    }
    next(new AppError('Invalid or expired authentication token', HTTP_STATUS.UNAUTHORIZED));
  }
}
