import type { NextFunction, Response } from 'express';
import type { AuthedRequest } from './middleware.ts';
import { loadDb, type OdsDatabase, type StoredUser } from './store.ts';
import { verifyTotpCode } from './totp.ts';

export function isOwnerUser(db: OdsDatabase, userId: string): boolean {
  const user = db.users.find((u) => u.id === userId);
  return Boolean(user && user.ownerAccount && user.role === 'admin' && user.active);
}

/** Owner-only routes. Sessions are already authenticated by requireAuth. */
export function requireOwnerSession() {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    if (!req.user || !isOwnerUser(loadDb(), req.user.id)) {
      res.status(403).json({ error: 'Owner access is required for this action.' });
      return;
    }
    next();
  };
}

/** Destructive actions need a current authenticator code, every time. Backup codes are not accepted here. */
export function confirmTotp(user: StoredUser | undefined, code: unknown): boolean {
  return Boolean(
    user &&
      user.mfaEnabled &&
      user.totpSecret &&
      typeof code === 'string' &&
      /^\d{6}$/.test(code) &&
      verifyTotpCode(user.totpSecret, code)
  );
}
