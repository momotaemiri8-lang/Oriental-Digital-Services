import { deleteLocalFile } from './storage.ts';
import type { OdsDatabase } from './store.ts';

/** Transient or secret collections that never leave the server in an export. */
export const EXPORT_EXCLUDED = ['sessions', 'authTokens', 'pendingSignups'] as const;

export const ALL_COLLECTIONS = [
  'siteConfig', 'services', 'portfolioItems', 'documentTemplates', 'knowledgeBase', 'faqs',
  'testimonials', 'users', 'sessions', 'authTokens', 'pendingSignups', 'files', 'inquiries',
  'orders', 'documents', 'invoices', 'notifications', 'auditLogs', 'aiLogs', 'aiRequests',
] as const;

const EXPORTED = ALL_COLLECTIONS.filter((k) => !(EXPORT_EXCLUDED as readonly string[]).includes(k));
const LIST_KEYS = EXPORTED.filter((k) => k !== 'siteConfig');
const ROLES = ['customer', 'staff', 'admin'];

/** Work that is cleared by an operations reset. Users, services, CMS content and audit history stay. */
export const OPERATIONAL_COLLECTIONS = [
  'orders', 'documents', 'invoices', 'inquiries', 'notifications', 'aiLogs', 'aiRequests', 'pendingSignups',
] as const;

export function buildExport(db: OdsDatabase): Record<string, unknown> {
  const data: Record<string, unknown> = {};
  for (const key of EXPORTED) data[key] = (db as unknown as Record<string, unknown>)[key];
  return data;
}

export function countRecords(data: Record<string, unknown>): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const key of EXPORTED) {
    const value = data[key];
    if (Array.isArray(value)) counts[key] = value.length;
    else if (value && typeof value === 'object') counts[key] = 1;
  }
  return counts;
}

export interface ImportCheck {
  errors: string[];
  counts: Record<string, number>;
  db: OdsDatabase | null;
}

/** Validates an export before anything is written. The file must include the current owner account. */
export function checkImport(raw: unknown, currentOwnerEmail: string): ImportCheck {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { errors: ['The file is not a valid export.'], counts: {}, db: null };
  }
  const data = raw as Record<string, unknown>;
  const errors: string[] = [];
  for (const key of EXPORTED) {
    if (!(key in data)) errors.push(`Missing section: ${key}.`);
  }
  if ('siteConfig' in data && (!data.siteConfig || typeof data.siteConfig !== 'object' || Array.isArray(data.siteConfig))) {
    errors.push('siteConfig must be an object.');
  }
  for (const key of LIST_KEYS) {
    if (key in data && !Array.isArray(data[key])) errors.push(`${key} must be a list.`);
  }
  const users = Array.isArray(data.users) ? (data.users as Array<Record<string, unknown>>) : [];
  users.forEach((u, i) => {
    if (
      typeof u?.id !== 'string' ||
      typeof u.email !== 'string' ||
      typeof u.passwordHash !== 'string' ||
      typeof u.passwordSalt !== 'string' ||
      !ROLES.includes(u.role as string)
    ) {
      errors.push(`User ${i + 1} is incomplete or has an unknown role.`);
    }
  });
  if (errors.length === 0) {
    const owner = users.find(
      (u) => u.ownerAccount === true && u.role === 'admin' && u.active === true && u.email === currentOwnerEmail
    );
    if (!owner) errors.push('The file must include the current owner account, so you are not locked out.');
  }
  const counts = countRecords(data);
  if (errors.length > 0) return { errors, counts, db: null };
  // Sessions and sign-up codes are never restored: everyone signs in again after an import.
  const db = { ...data, sessions: [], authTokens: [], pendingSignups: [] } as unknown as OdsDatabase;
  return { errors, counts, db };
}

/** Clears operational records and the customer files they reference. Returns how many of each were removed. */
export function resetOperations(db: OdsDatabase): Record<string, number> {
  const removed: Record<string, number> = {};
  const bag = db as unknown as Record<string, unknown[]>;
  for (const key of OPERATIONAL_COLLECTIONS) {
    removed[key] = bag[key].length;
    bag[key] = [];
  }
  for (const file of db.files) {
    try {
      deleteLocalFile(file.storageKey);
    } catch {
      // already gone from disk; the record is still removed
    }
  }
  removed.files = db.files.length;
  db.files = [];
  return removed;
}
