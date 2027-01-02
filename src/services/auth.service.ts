import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { HTTP_STATUS } from '../constants/httpStatus';
import { AdminUser, IAdminUser } from '../models/AdminUser.model';
import { AppError } from '../utils/AppError';
import { signAdminToken } from '../utils/jwt';
import { isEmailProviderConfigured, sendAdminPasswordResetOtpEmail } from './email.service';

const MAX_OTP_ATTEMPTS = 5;
const OTP_RESEND_COOLDOWN_MS = 60 * 1000;

export async function loginAdmin(email: string, password: string): Promise<{
  token: string;
  admin: { id: string; name: string; email: string; role: string };
}> {
  const admin = await AdminUser.findOne({ email: email.toLowerCase() }).select('+passwordHash');

  if (!admin || !admin.isActive) {
    throw new AppError('Invalid email or password', HTTP_STATUS.UNAUTHORIZED);
  }

  const isMatch = await bcrypt.compare(password, admin.passwordHash);
  if (!isMatch) {
    throw new AppError('Invalid email or password', HTTP_STATUS.UNAUTHORIZED);
  }

  admin.lastLoginAt = new Date();
  await admin.save();

  const token = signAdminToken({
    sub: admin._id.toString(),
    email: admin.email,
    role: admin.role,
    tokenVersion: admin.tokenVersion ?? 0,
  });

  return {
    token,
    admin: {
      id: admin._id.toString(),
      name: admin.name,
      email: admin.email,
      role: admin.role,
    },
  };
}

export async function revokeAdminSessions(adminId: string): Promise<void> {
  await AdminUser.findByIdAndUpdate(adminId, { $inc: { tokenVersion: 1 } });
}

export async function getAdminProfile(adminId: string): Promise<IAdminUser> {
  const admin = await AdminUser.findById(adminId);
  if (!admin || !admin.isActive) {
    throw new AppError('Admin not found', HTTP_STATUS.NOT_FOUND);
  }
  return admin;
}

export async function requestAdminPasswordReset(email: string): Promise<void> {
  if (!isEmailProviderConfigured()) {
    throw new AppError(
      'Password recovery email service is currently unavailable. Please contact support.',
      HTTP_STATUS.INTERNAL_SERVER_ERROR
    );
  }

  const admin = await AdminUser.findOne({ email: email.toLowerCase(), isActive: true }).select(
    '+resetOtpLastRequestedAt'
  );
  // Do not expose whether an admin email address exists
  if (!admin) {
    return;
  }

  if (
    admin.resetOtpLastRequestedAt &&
    Date.now() - admin.resetOtpLastRequestedAt.getTime() < OTP_RESEND_COOLDOWN_MS
  ) {
    throw new AppError(
      'Please wait 60 seconds before requesting another reset code.',
      HTTP_STATUS.TOO_MANY_REQUESTS
    );
  }

  const otp = String(crypto.randomInt(100000, 999999));
  const tokenHash = crypto.createHash('sha256').update(otp).digest('hex');

  admin.resetPasswordTokenHash = tokenHash;
  admin.resetPasswordExpiresAt = new Date(Date.now() + 15 * 60 * 1000);
  admin.resetOtpAttempts = 0;
  admin.resetOtpLastRequestedAt = new Date();
  await admin.save();

  try {
    await sendAdminPasswordResetOtpEmail({
      to: admin.email,
      adminName: admin.name,
      otp,
    });
  } catch {
    // Roll back OTP state if email delivery fails so we never leave an undelivered active OTP
    admin.resetPasswordTokenHash = undefined;
    admin.resetPasswordExpiresAt = undefined;
    admin.resetOtpAttempts = 0;
    await admin.save();
    throw new AppError(
      'Unable to send reset code right now. Please try again later.',
      HTTP_STATUS.INTERNAL_SERVER_ERROR
    );
  }
}

export async function resetAdminPassword(
  email: string,
  otp: string,
  newPassword: string
): Promise<void> {
  const admin = await AdminUser.findOne({
    email: email.toLowerCase(),
    isActive: true,
    resetPasswordExpiresAt: { $gt: new Date() },
  }).select('+resetPasswordTokenHash +resetPasswordExpiresAt +resetOtpAttempts');

  if (!admin || !admin.resetPasswordTokenHash) {
    throw new AppError('Invalid or expired verification code', HTTP_STATUS.BAD_REQUEST);
  }

  const tokenHash = crypto.createHash('sha256').update(otp).digest('hex');
  if (tokenHash !== admin.resetPasswordTokenHash) {
    const nextAttempts = (admin.resetOtpAttempts ?? 0) + 1;
    admin.resetOtpAttempts = nextAttempts;
    if (nextAttempts >= MAX_OTP_ATTEMPTS) {
      admin.resetPasswordTokenHash = undefined;
      admin.resetPasswordExpiresAt = undefined;
    }
    await admin.save();
    throw new AppError(
      nextAttempts >= MAX_OTP_ATTEMPTS
        ? 'Too many invalid attempts. Please request a new reset code.'
        : 'Invalid or expired verification code',
      HTTP_STATUS.BAD_REQUEST
    );
  }

  admin.passwordHash = await bcrypt.hash(newPassword, 12);
  admin.resetPasswordTokenHash = undefined;
  admin.resetPasswordExpiresAt = undefined;
  admin.resetOtpAttempts = 0;
  admin.resetOtpLastRequestedAt = undefined;
  admin.tokenVersion = (admin.tokenVersion ?? 0) + 1;
  await admin.save();
}
