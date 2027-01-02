import { Request, Response } from 'express';
import { env } from '../config/env';
import { HTTP_STATUS } from '../constants/httpStatus';
import * as authService from '../services/auth.service';
import { asyncHandler } from '../utils/asyncHandler';
import { verifyAdminToken } from '../utils/jwt';

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

export const register = asyncHandler(async (req: Request, res: Response) => {
  const { name, email, password } = req.body as {
    name: string;
    email: string;
    password: string;
  };
  const user = await authService.registerUser(name, email, password);

  res.status(HTTP_STATUS.CREATED).json({
    success: true,
    message: 'Account created. An owner must assign an admin role before you can sign in.',
    data: { user },
  });
});

export const login = asyncHandler(async (req: Request, res: Response) => {
  const { email, password } = req.body as { email: string; password: string };
  const result = await authService.loginAdmin(email, password);

  const isProd = env.NODE_ENV === 'production';
  res.cookie(env.COOKIE_NAME, result.token, {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
    maxAge: SEVEN_DAYS_MS,
  });

  res.status(HTTP_STATUS.OK).json({
    success: true,
    message: 'Logged in successfully',
    data: { admin: result.admin },
  });
});

export const logout = asyncHandler(async (req: Request, res: Response) => {
  const token = req.cookies?.[env.COOKIE_NAME] as string | undefined;
  if (token) {
    try {
      const decoded = verifyAdminToken(token);
      await authService.revokeAdminSessions(decoded.sub);
    } catch {
      // Ignore invalid token during logout
    }
  }

  const isProd = env.NODE_ENV === 'production';
  res.clearCookie(env.COOKIE_NAME, {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
  });

  res.status(HTTP_STATUS.OK).json({
    success: true,
    message: 'Logged out successfully',
    data: null,
  });
});

export const me = asyncHandler(async (req: Request, res: Response) => {
  const admin = await authService.getAdminProfile(req.admin!.sub);
  res.status(HTTP_STATUS.OK).json({
    success: true,
    data: {
      admin: {
        id: admin._id.toString(),
        name: admin.name,
        email: admin.email,
        role: admin.role,
      },
    },
  });
});

export const forgotPassword = asyncHandler(async (req: Request, res: Response) => {
  const { email } = req.body as { email: string };
  await authService.requestAdminPasswordReset(email);

  res.status(HTTP_STATUS.OK).json({
    success: true,
    message: 'If an active admin account exists for that email, a reset code has been sent.',
    data: null,
  });
});

export const resetPassword = asyncHandler(async (req: Request, res: Response) => {
  const { email, otp, newPassword } = req.body as {
    email: string;
    otp: string;
    newPassword: string;
  };
  await authService.resetAdminPassword(email, otp, newPassword);

  res.status(HTTP_STATUS.OK).json({
    success: true,
    message: 'Password updated successfully. You can now sign in.',
    data: null,
  });
});
