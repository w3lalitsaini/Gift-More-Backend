import jwt, { SignOptions } from 'jsonwebtoken';
import { env } from '../config/env';
import { AdminRole } from '../constants/roles';

export interface AdminJwtPayload {
  sub: string;
  email: string;
  role: AdminRole;
  tokenVersion: number;
}

export function signAdminToken(payload: AdminJwtPayload): string {
  const options: SignOptions = {
    expiresIn: env.JWT_EXPIRES_IN as SignOptions['expiresIn'],
  };
  return jwt.sign(payload, env.JWT_SECRET, options);
}

export function verifyAdminToken(token: string): AdminJwtPayload {
  return jwt.verify(token, env.JWT_SECRET) as AdminJwtPayload;
}
