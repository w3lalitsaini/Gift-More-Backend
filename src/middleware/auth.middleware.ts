import { NextFunction, Request, Response } from 'express';
import { env } from '../config/env';
import { HTTP_STATUS } from '../constants/httpStatus';
import { ADMIN_ROLES, AdminRole } from '../constants/roles';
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
    const admin = await AdminUser.findById(decoded.sub).select('isActive role email tokenVersion');

    if (!admin || !admin.isActive) {
      throw new AppError('Admin account is inactive or not found', HTTP_STATUS.UNAUTHORIZED);
    }

    if (admin.role !== ADMIN_ROLES.OWNER && admin.role !== ADMIN_ROLES.MANAGER) {
      throw new AppError(
        'Admin privileges required. Please ask an owner to promote your role.',
        HTTP_STATUS.FORBIDDEN
      );
    }

    if ((decoded.tokenVersion ?? 0) !== (admin.tokenVersion ?? 0)) {
      throw new AppError('Session has been invalidated. Please sign in again.', HTTP_STATUS.UNAUTHORIZED);
    }

    req.admin = {
      sub: admin._id.toString(),
      email: admin.email,
      role: admin.role,
      tokenVersion: admin.tokenVersion ?? 0,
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

export function requireRole(...allowedRoles: AdminRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.admin) {
      next(new AppError('Authentication required', HTTP_STATUS.UNAUTHORIZED));
      return;
    }
    if (!allowedRoles.includes(req.admin.role)) {
      next(
        new AppError(
          'You do not have permission to perform this action',
          HTTP_STATUS.FORBIDDEN
        )
      );
      return;
    }
    next();
  };
}
