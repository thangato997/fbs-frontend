import type { ParseKeys } from 'i18next';
import {
  AlertTriangle,
  BarChart3,
  FileClock,
  LayoutDashboard,
  Plane,
  ReceiptText,
  RotateCcw,
  Tag,
  Users,
  type LucideIcon,
} from 'lucide-react';
import {
  ADMIN_ROLES,
  OPS_ADMIN_ROLES,
  SUPER_ADMIN_ROLES,
  type UserRole,
} from '@/features/auth';

export type AdminNavGroupKey = 'operations' | 'management' | 'system';

export type AdminNavBadgeKey =
  | 'exceptionQueueCount'
  | 'pendingRefundExchangeCount'
  | 'reconciliationDiscrepancyCount';

export interface AdminNavItem {
  id: string;
  path: string;
  labelKey: ParseKeys<'admin'>;
  icon: LucideIcon;
  group: AdminNavGroupKey;
  allowedRoles: readonly UserRole[];
  end?: boolean;
  badgeKey?: AdminNavBadgeKey;
}

export const ADMIN_NAV_ITEMS: readonly AdminNavItem[] = [
  {
    id: 'dashboard',
    path: '/admin',
    labelKey: 'nav.items.dashboard',
    icon: LayoutDashboard,
    group: 'operations',
    allowedRoles: ADMIN_ROLES,
    end: true,
  },
  {
    id: 'bookings',
    path: '/admin/bookings',
    labelKey: 'nav.items.bookings',
    icon: ReceiptText,
    group: 'operations',
    allowedRoles: ADMIN_ROLES,
  },
  {
    id: 'failed-orders',
    path: '/admin/failed-orders',
    labelKey: 'nav.items.failedOrders',
    icon: AlertTriangle,
    group: 'operations',
    allowedRoles: ADMIN_ROLES,
    badgeKey: 'exceptionQueueCount',
  },
  {
    id: 'refunds',
    path: '/admin/refunds',
    labelKey: 'nav.items.refunds',
    icon: RotateCcw,
    group: 'operations',
    allowedRoles: ADMIN_ROLES,
    badgeKey: 'pendingRefundExchangeCount',
  },
  {
    id: 'flights',
    path: '/admin/flights',
    labelKey: 'nav.items.flights',
    icon: Plane,
    group: 'management',
    allowedRoles: OPS_ADMIN_ROLES,
  },
  {
    id: 'promotions',
    path: '/admin/promotions',
    labelKey: 'nav.items.promotions',
    icon: Tag,
    group: 'management',
    allowedRoles: ADMIN_ROLES,
  },
  {
    id: 'reports',
    path: '/admin/reports',
    labelKey: 'nav.items.reports',
    icon: BarChart3,
    group: 'management',
    allowedRoles: ADMIN_ROLES,
    badgeKey: 'reconciliationDiscrepancyCount',
  },
  {
    id: 'users',
    path: '/admin/users',
    labelKey: 'nav.items.users',
    icon: Users,
    group: 'system',
    allowedRoles: SUPER_ADMIN_ROLES,
  },
  {
    id: 'audit-logs',
    path: '/admin/audit-logs',
    labelKey: 'nav.items.auditLogs',
    icon: FileClock,
    group: 'system',
    allowedRoles: SUPER_ADMIN_ROLES,
  },
];

export const ADMIN_NAV_GROUPS: readonly {
  key: AdminNavGroupKey;
  labelKey: ParseKeys<'admin'>;
}[] = [
  { key: 'operations', labelKey: 'nav.groups.operations' },
  { key: 'management', labelKey: 'nav.groups.management' },
  { key: 'system', labelKey: 'nav.groups.system' },
];
