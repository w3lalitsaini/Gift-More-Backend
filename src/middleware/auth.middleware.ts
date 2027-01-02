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

export async function authenticateUser(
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
    const user = await AdminUser.findById(decoded.sub).select('isActive role email tokenVersion');

    if (!user || !user.isActive) {
      throw new AppError('Account is inactive or not found', HTTP_STATUS.UNAUTHORIZED);
    }

    if ((decoded.tokenVersion ?? 0) !== (user.tokenVersion ?? 0)) {
      throw new AppError('Session has been invalidated. Please sign in again.', HTTP_STATUS.UNAUTHORIZED);
    }

    req.admin = {
      sub: user._id.toString(),
      email: user.email,
      role: user.role,
      tokenVersion: user.tokenVersion ?? 0,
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

export async function authenticateAdmin(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  await authenticateUser(req, res, (err?: unknown) => {
    if (err) {
      next(err);
      return;
    }
    if (
      !req.admin ||
      (req.admin.role !== ADMIN_ROLES.OWNER && req.admin.role !== ADMIN_ROLES.MANAGER)
    ) {
      next(
        new AppError(
          'Admin privileges required. Please ask an owner to promote your role.',
          HTTP_STATUS.FORBIDDEN
        )
      );
      return;
    }
    next();
  });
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
