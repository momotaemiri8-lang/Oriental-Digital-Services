import type { NextFunction, Request, Response } from 'express';

interface Bucket {
  hits: number[];
}

const buckets = new Map<string, Bucket>();

// Periodic cleanup so memory never grows unbounded
setInterval(() => {
  const cutoff = Date.now() - 1000 * 60 * 60;
  for (const [key, bucket] of buckets.entries()) {
    bucket.hits = bucket.hits.filter((ts) => ts > cutoff);
    if (bucket.hits.length === 0) buckets.delete(key);
  }
}, 1000 * 60 * 5).unref();

export function getClientIp(req: Request): string {
  const forwarded = req.header('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  return req.socket.remoteAddress || 'unknown';
}

export function createRateLimiter(options: {
  name: string;
  windowMs: number;
  max: number;
  keyFn?: (req: Request) => string;
  message?: string;
}) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const key = `${options.name}:${options.keyFn ? options.keyFn(req) : getClientIp(req)}`;
    const now = Date.now();
    const start = now - options.windowMs;
    const bucket = buckets.get(key) ?? { hits: [] };
    bucket.hits = bucket.hits.filter((ts) => ts > start);

    if (bucket.hits.length >= options.max) {
      const oldest = bucket.hits[0] ?? now;
      const retryAfterSec = Math.max(1, Math.ceil((oldest + options.windowMs - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({
        error: options.message || 'Too many requests. Please wait a moment and try again.',
        code: 'RATE_LIMITED',
      });
      return;
    }

    bucket.hits.push(now);
    buckets.set(key, bucket);
    next();
  };
}

// Per-email consecutive login failure lockout
const loginFailures = new Map<string, { count: number; lockedUntil: number }>();

export function isLoginLocked(email: string): boolean {
  const entry = loginFailures.get(email.toLowerCase());
  if (!entry) return false;
  if (entry.lockedUntil > Date.now()) return true;
  if (entry.lockedUntil !== 0 && entry.lockedUntil <= Date.now()) {
    loginFailures.delete(email.toLowerCase());
  }
  return false;
}

export function recordLoginFailure(email: string): void {
  const key = email.toLowerCase();
  const entry = loginFailures.get(key) ?? { count: 0, lockedUntil: 0 };
  entry.count += 1;
  if (entry.count >= 5) {
    entry.lockedUntil = Date.now() + 1000 * 60 * 15; // 15 minutes
    entry.count = 0;
  }
  loginFailures.set(key, entry);
}

export function clearLoginFailures(email: string): void {
  loginFailures.delete(email.toLowerCase());
}
