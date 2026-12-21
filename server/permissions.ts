import type { UserRole } from './store.ts';

export type Permission =
  | 'orders:own'
  | 'orders:read_all'
  | 'orders:fulfill'
  | 'orders:assign'
  | 'documents:own'
  | 'invoices:own'
  | 'invoices:manage'
  | 'services:manage'
  | 'templates:manage'
  | 'site:manage'
  | 'knowledge:manage'
  | 'users:manage'
  | 'inquiries:manage'
  | 'audit:read'
  | 'system:read';

const ROLE_PERMISSIONS: Record<UserRole, Set<Permission>> = {
  customer: new Set(['orders:own', 'documents:own', 'invoices:own']),
  staff: new Set(['orders:own', 'documents:own', 'invoices:own', 'orders:read_all', 'orders:fulfill']),
  admin: new Set([
    'orders:own',
    'orders:read_all',
    'orders:fulfill',
    'orders:assign',
    'documents:own',
    'invoices:own',
    'invoices:manage',
    'services:manage',
    'templates:manage',
    'site:manage',
    'knowledge:manage',
    'users:manage',
    'inquiries:manage',
    'audit:read',
    'system:read',
  ]),
};

export function hasPermission(role: UserRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role]?.has(permission) ?? false;
}
