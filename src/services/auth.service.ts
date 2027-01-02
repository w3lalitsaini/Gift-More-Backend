import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { HTTP_STATUS } from '../constants/httpStatus';
import { ADMIN_ROLES } from '../constants/roles';
import { AdminUser, IAdminUser } from '../models/AdminUser.model';
import { AppError } from '../utils/AppError';
import { signAdminToken } from '../utils/jwt';
import { isEmailProviderConfigured, sendAdminPasswordResetOtpEmail } from './email.service';

const MAX_OTP_ATTEMPTS = 5;
const OTP_RESEND_COOLDOWN_MS = 60 * 1000;

export async function registerUser(
  name: string,
  email: string,
  password: string
): Promise<{ id: string; name: string; email: string; role: string }> {
  const normalizedEmail = email.toLowerCase().trim();
  const existing = await AdminUser.findOne({ email: normalizedEmail });
  if (existing) {
    throw new AppError('An account with this email already exists', HTTP_STATUS.CONFLICT);
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const created = await AdminUser.create({
    name: name.trim(),
    email: normalizedEmail,
    passwordHash,
    role: ADMIN_ROLES.USER,
    isActive: true,
  });

  return {
    id: created._id.toString(),
    name: created.name,
    email: created.email,
    role: created.role,
  };
}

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

  if (admin.role !== ADMIN_ROLES.OWNER && admin.role !== ADMIN_ROLES.MANAGER) {
    throw new AppError(
      'Your account is pending admin role approval.',
      HTTP_STATUS.FORBIDDEN
    );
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

  const normalizedEmail = email.toLowerCase().trim();
  const admin = await AdminUser.findOne({ email: normalizedEmail, isActive: true }).select(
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

  await AdminUser.findByIdAndUpdate(admin._id, {
    $set: {
      resetPasswordTokenHash: tokenHash,
      resetPasswordExpiresAt: new Date(Date.now() + 15 * 60 * 1000),
      resetOtpAttempts: 0,
      resetOtpLastRequestedAt: new Date(),
    },
  });

  try {
    await sendAdminPasswordResetOtpEmail({
      to: admin.email,
      adminName: admin.name,
      otp,
    });
  } catch {
    // Roll back OTP state if email delivery fails
    await AdminUser.findByIdAndUpdate(admin._id, {
      $unset: {
        resetPasswordTokenHash: 1,
        resetPasswordExpiresAt: 1,
      },
      $set: {
        resetOtpAttempts: 0,
      },
    });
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
  const normalizedEmail = email.toLowerCase().trim();
  const tokenHash = crypto.createHash('sha256').update(otp).digest('hex');
  const newPasswordHash = await bcrypt.hash(newPassword, 12);
  const now = new Date();

  // Atomic single-use OTP consumption: only ONE concurrent request can match and consume this OTP
  const consumed = await AdminUser.findOneAndUpdate(
    {
      email: normalizedEmail,
      isActive: true,
      resetPasswordTokenHash: tokenHash,
      resetPasswordExpiresAt: { $gt: now },
      resetOtpAttempts: { $lt: MAX_OTP_ATTEMPTS },
    },
    {
      $set: {
        passwordHash: newPasswordHash,
        resetOtpAttempts: 0,
      },
      $unset: {
        resetPasswordTokenHash: 1,
        resetPasswordExpiresAt: 1,
        resetOtpLastRequestedAt: 1,
      },
      $inc: {
        tokenVersion: 1,
      },
    },
    { new: true }
  );

  if (consumed) {
    return;
  }

  // Atomically increment failed attempts if an active unexpired OTP exists for this account
  const failedAttemptDoc = await AdminUser.findOneAndUpdate(
    {
      email: normalizedEmail,
      isActive: true,
      resetPasswordTokenHash: { $exists: true },
      resetPasswordExpiresAt: { $gt: now },
    },
    {
      $inc: { resetOtpAttempts: 1 },
    },
    { new: true }
  ).select('+resetOtpAttempts');

  if (failedAttemptDoc && (failedAttemptDoc.resetOtpAttempts ?? 0) >= MAX_OTP_ATTEMPTS) {
    await AdminUser.updateOne(
      { _id: failedAttemptDoc._id, resetOtpAttempts: { $gte: MAX_OTP_ATTEMPTS } },
      {
        $unset: {
          resetPasswordTokenHash: 1,
          resetPasswordExpiresAt: 1,
        },
      }
    );
    throw new AppError(
      'Too many invalid attempts. Please request a new reset code.',
      HTTP_STATUS.BAD_REQUEST
    );
  }

  throw new AppError('Invalid or expired verification code', HTTP_STATUS.BAD_REQUEST);
}
