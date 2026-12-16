import type { components } from '@/api/generated/schema';

export type UserRole = components['schemas']['UserSummary']['role'];

export const MEMBER_ROLES: readonly UserRole[] = [
  'MEMBER',
  'CS_STAFF',
  'OPS_ADMIN',
  'SUPER_ADMIN',
];
export const ADMIN_ROLES: readonly UserRole[] = ['CS_STAFF', 'OPS_ADMIN', 'SUPER_ADMIN'];
export const OPS_ADMIN_ROLES: readonly UserRole[] = ['OPS_ADMIN', 'SUPER_ADMIN'];
export const SUPER_ADMIN_ROLES: readonly UserRole[] = ['SUPER_ADMIN'];

export function hasRequiredRole(
  user: components['schemas']['UserSummary'] | null,
  allowedRoles?: readonly UserRole[],
): boolean {
  if (!user || !allowedRoles?.length) {
    return false;
  }
  return allowedRoles.includes(user.role);
}
