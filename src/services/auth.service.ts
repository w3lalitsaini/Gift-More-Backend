import bcrypt from 'bcryptjs';
import { HTTP_STATUS } from '../constants/httpStatus';
import { AdminUser, IAdminUser } from '../models/AdminUser.model';
import { AppError } from '../utils/AppError';
import { signAdminToken } from '../utils/jwt';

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

export async function getAdminProfile(adminId: string): Promise<IAdminUser> {
  const admin = await AdminUser.findById(adminId);
  if (!admin || !admin.isActive) {
    throw new AppError('Admin not found', HTTP_STATUS.NOT_FOUND);
  }
  return admin;
}
