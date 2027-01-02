export const ADMIN_ROLES = {
  OWNER: 'owner',
  MANAGER: 'manager',
  USER: 'user',
} as const;

export type AdminRole = (typeof ADMIN_ROLES)[keyof typeof ADMIN_ROLES];
