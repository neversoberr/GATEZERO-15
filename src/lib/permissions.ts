import { Role } from '@/generated/prisma/client';

// ============================================================
// Central permission matrix. Every protected page and API
// checks permissions through these helpers so access rules live
// in exactly one place.
// ============================================================

export const PERMISSIONS = {
  'browse:public': ['GUEST', 'CUSTOMER', 'ORGANIZER', 'TEAM', 'PROMOTER', 'CHECKIN', 'ADMIN', 'SUPERADMIN'],
  'checkout:create': ['GUEST', 'CUSTOMER', 'ORGANIZER', 'TEAM', 'PROMOTER', 'CHECKIN', 'ADMIN', 'SUPERADMIN'],
  'account:view': ['CUSTOMER', 'ORGANIZER', 'TEAM', 'PROMOTER', 'CHECKIN', 'ADMIN', 'SUPERADMIN'],
  'account:manage': ['CUSTOMER', 'ORGANIZER', 'TEAM', 'PROMOTER', 'CHECKIN', 'ADMIN', 'SUPERADMIN'],
  'ticket:transfer': ['CUSTOMER', 'ORGANIZER', 'TEAM', 'PROMOTER', 'ADMIN', 'SUPERADMIN'],
  'support:create': ['GUEST', 'CUSTOMER', 'ORGANIZER', 'TEAM', 'PROMOTER', 'CHECKIN', 'ADMIN', 'SUPERADMIN'],
  'organizer:dashboard': ['ORGANIZER', 'TEAM', 'ADMIN', 'SUPERADMIN'],
  'organizer:manage-events': ['ORGANIZER', 'TEAM'],
  'organizer:finance': ['ORGANIZER', 'TEAM'],
  'organizer:team': ['ORGANIZER', 'TEAM'],
  'organizer:promotions': ['ORGANIZER', 'TEAM'],
  'organizer:affiliates': ['ORGANIZER', 'TEAM'],
  'promoter:dashboard': ['PROMOTER'],
  'checkin:use': ['CHECKIN', 'ORGANIZER', 'TEAM', 'ADMIN', 'SUPERADMIN'],
  'admin:dashboard': ['ADMIN', 'SUPERADMIN'],
  'admin:users': ['ADMIN', 'SUPERADMIN'],
  'admin:events': ['ADMIN', 'SUPERADMIN'],
  'admin:finance': ['ADMIN', 'SUPERADMIN'],
  'admin:settings': ['SUPERADMIN'],
  'admin:refunds': ['ADMIN', 'SUPERADMIN'],
} as const;

export type Permission = keyof typeof PERMISSIONS;

const ROLE_RANK: Record<string, number> = {
  GUEST: 0,
  CUSTOMER: 1,
  CHECKIN: 2,
  PROMOTER: 3,
  TEAM: 4,
  ORGANIZER: 5,
  ADMIN: 6,
  SUPERADMIN: 7,
};

export function can(role: Role | 'GUEST' | null | undefined, permission: Permission): boolean {
  const r = role ?? 'GUEST';
  return (PERMISSIONS[permission] as readonly string[]).includes(r);
}

/** True when `role` is at least as privileged as `minimum`. */
export function atLeast(role: Role | 'GUEST' | null | undefined, minimum: Role | 'GUEST'): boolean {
  return ROLE_RANK[role ?? 'GUEST'] >= ROLE_RANK[minimum];
}

/** Which dashboards a signed-in user may enter (for the account switcher). */
export function dashboardFor(role: Role | 'GUEST' | null): string | null {
  switch (role) {
    case 'SUPERADMIN':
    case 'ADMIN':
      return '/admin';
    case 'ORGANIZER':
    case 'TEAM':
      return '/org';
    case 'PROMOTER':
      return '/promoter';
    case 'CHECKIN':
      return '/checkin';
    case 'CUSTOMER':
      return '/account';
    default:
      return null;
  }
}

export const ROLE_LABELS: Record<string, string> = {
  CUSTOMER: 'customer',
  ORGANIZER: 'organizer',
  TEAM: 'team member',
  PROMOTER: 'promoter',
  CHECKIN: 'check-in staff',
  ADMIN: 'administrator',
  SUPERADMIN: 'super administrator',
};
