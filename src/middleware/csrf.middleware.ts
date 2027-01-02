import { NextFunction, Request, Response } from 'express';
import { env } from '../config/env';
import { HTTP_STATUS } from '../constants/httpStatus';
import { AppError } from '../utils/AppError';

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export function verifyCsrfOrigin(req: Request, _res: Response, next: NextFunction): void {
  if (!MUTATING_METHODS.has(req.method)) {
    next();
    return;
  }

  // Enforce origin check whenever an admin session cookie is present
  const hasSessionCookie = Boolean(req.cookies?.[env.COOKIE_NAME]);
  if (!hasSessionCookie) {
    next();
    return;
  }

  const origin = req.headers.origin;
  const referer = req.headers.referer;
  const allowedOrigin = new URL(env.CLIENT_URL).origin;

  if (origin) {
    if (origin !== allowedOrigin) {
      next(new AppError('Cross-origin request blocked', HTTP_STATUS.FORBIDDEN));
      return;
    }
    next();
    return;
  }

  if (referer) {
    try {
      if (new URL(referer).origin !== allowedOrigin) {
        next(new AppError('Cross-origin request blocked', HTTP_STATUS.FORBIDDEN));
        return;
      }
      next();
      return;
    } catch {
      next(new AppError('Invalid referer header', HTTP_STATUS.FORBIDDEN));
      return;
    }
  }

  // Reject cookie-authenticated mutating requests with neither Origin nor Referer
  next(new AppError('Missing request origin for authenticated mutation', HTTP_STATUS.FORBIDDEN));
}
