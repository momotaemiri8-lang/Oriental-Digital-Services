import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { hasPermission, type Permission } from './permissions.ts';
import { loadDb, saveDb, type StoredSession, type StoredUser } from './store.ts';
import { hashToken } from './totp.ts';

export const SESSION_COOKIE_NAME = 'ods_session';
export const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

export interface AuthedRequest extends Request {
  user?: StoredUser;
  sessionRecord?: StoredSession;
  rawToken?: string;
}

export function parseCookies(header?: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) out[key] = decodeURIComponent(val);
  }
  return out;
}

export function extractAuthToken(req: Request): { token: string | null; source: 'bearer' | 'cookie' | null } {
  const auth = req.header('Authorization');
  if (auth) {
    const match = auth.match(/^Bearer\s+(\S+)$/i);
    if (match) return { token: match[1], source: 'bearer' };
  }
  const cookies = parseCookies(req.header('Cookie'));
  if (cookies[SESSION_COOKIE_NAME]) {
    return { token: cookies[SESSION_COOKIE_NAME], source: 'cookie' };
  }
  return { token: null, source: null };
}

export function setSessionCookie(res: Response, token: string): void {
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`,
  ];
  if (process.env.NODE_ENV === 'production') {
    parts.push('Secure');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

export function clearSessionCookie(res: Response): void {
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=0',
  ];
  if (process.env.NODE_ENV === 'production') {
    parts.push('Secure');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

export function createPersistedSession(userId: string, req: Request): string {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const now = new Date();
  const db = loadDb();
  // Purge expired sessions opportunistically
  db.sessions = db.sessions.filter((s) => s.expiresAt > now.getTime());
  db.sessions.unshift({
    id: `ses_${crypto.randomBytes(6).toString('hex')}`,
    tokenHash: hashToken(rawToken),
    userId,
    userAgent: cleanString(req.header('User-Agent') || 'Browser', 160),
    createdAt: now.toISOString(),
    lastSeenAt: now.toISOString(),
    expiresAt: now.getTime() + SESSION_TTL_MS,
  });
  db.sessions = db.sessions.slice(0, 500);
  saveDb(db);
  return rawToken;
}

export function resolveSession(req: Request): { user: StoredUser; session: StoredSession; token: string } | null {
  const { token } = extractAuthToken(req);
  if (!token) return null;
  const tokenHash = hashToken(token);
  const db = loadDb();
  const session = db.sessions.find((s) => s.tokenHash === tokenHash);
  if (!session || session.expiresAt < Date.now()) {
    if (session) {
      db.sessions = db.sessions.filter((s) => s.id !== session.id);
      saveDb(db);
    }
    return null;
  }
  const user = db.users.find((u) => u.id === session.userId && u.active);
  if (!user) return null;
  session.lastSeenAt = new Date().toISOString();
  return { user, session, token };
}

export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const resolved = resolveSession(req);
  if (!resolved) {
    res.status(401).json({ error: 'Please sign in to access this resource.', code: 'UNAUTHENTICATED' });
    return;
  }
  req.user = resolved.user;
  req.sessionRecord = resolved.session;
  req.rawToken = resolved.token;
  next();
}

export function requirePermission(permission: Permission) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required.', code: 'UNAUTHENTICATED' });
      return;
    }
    if (!hasPermission(req.user.role, permission)) {
      res.status(403).json({ error: 'You do not have permission for this action.', code: 'FORBIDDEN' });
      return;
    }
    next();
  };
}

export function cleanString(value: unknown, maxLen = 400): string {
  return typeof value === 'string' ? value.trim().slice(0, maxLen) : '';
}

export function cleanRecord(input: unknown, maxKeys = 24, maxValLen = 2000): Record<string, string> {
  const out: Record<string, string> = {};
  if (!input || typeof input !== 'object') return out;
  for (const [k, v] of Object.entries(input as Record<string, unknown>).slice(0, maxKeys)) {
    const safeKey = String(k).trim().slice(0, 60);
    if (!safeKey) continue;
    out[safeKey] = cleanString(String(v ?? ''), maxValLen);
  }
  return out;
}

export function isValidHttpUrl(url: string): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}
