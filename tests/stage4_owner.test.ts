import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ods-owner-'));
process.env.ODS_DATA_FILE = path.join(tmpDir, 'owner-ods-data.json');
process.env.NODE_ENV = 'test';

import type { Server } from 'node:http';
import { createApp } from '../server.ts';
import { generateTotpCode } from '../server/totp.ts';
import { buildExport, checkImport, resetOperations } from '../server/dataControl.ts';
import { ensureOwnerAccount, loadDb, type OdsDatabase, type StoredUser } from '../server/store.ts';

const json = { 'Content-Type': 'application/json' };

describe('Stage 4: owner account and data control', () => {
  let server: Server;
  let base = '';
  let token = '';
  let totpSecret = '';

  const call = (path: string, body: unknown, auth = true) =>
    fetch(`${base}${path}`, {
      method: 'POST',
      headers: auth ? { ...json, Authorization: `Bearer ${token}` } : json,
      body: JSON.stringify(body),
    });

  before(async () => {
    const app = createApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        base = `http://127.0.0.1:${typeof addr === 'object' && addr ? addr.port : 0}`;
        resolve();
      });
    });
    const claim = await fetch(`${base}/api/auth/claim-admin`, {
      method: 'POST',
      headers: json,
      body: JSON.stringify({ name: 'Owner Tester', email: 'owner@example.com', password: 'OwnerPass12345' }),
    });
    assert.equal(claim.status, 201, await claim.clone().text());
    token = ((await claim.json()) as { token: string }).token;
    const setup = await call('/api/auth/mfa/setup', {});
    totpSecret = ((await setup.json()) as { secret: string }).secret;
    const enable = await call('/api/auth/mfa/verify-enable', { code: generateTotpCode(totpSecret) });
    assert.equal(enable.status, 200, await enable.clone().text());
  });

  after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('marks the first admin as owner', () => {
    const owner = loadDb().users.find((u) => u.email === 'owner@example.com');
    assert.equal(owner?.ownerAccount, true);
  });

  it('refuses owner routes without a session', async () => {
    const res = await call('/api/owner/export', { totpCode: '000000' }, false);
    assert.equal(res.status, 401);
  });

  it('refuses export without a current authenticator code', async () => {
    const res = await call('/api/owner/export', { totpCode: '000000' });
    assert.equal(res.status, 403);
  });

  it('exports every collection except sessions and sign-up codes', async () => {
    const res = await call('/api/owner/export', { totpCode: generateTotpCode(totpSecret) });
    assert.equal(res.status, 200);
    const body = (await res.json()) as { data: Record<string, unknown> };
    assert.ok(Array.isArray((body.data as { users: unknown[] }).users));
    assert.equal('sessions' in body.data, false);
    assert.equal('authTokens' in body.data, false);
  });

  it('requires the typed phrase before resetting operations', async () => {
    const res = await call('/api/owner/reset', { totpCode: generateTotpCode(totpSecret), confirm: 'reset' });
    assert.equal(res.status, 400);
  });

  it('resets operations, keeps the owner, and snapshots the data first', async () => {
    const res = await call('/api/owner/reset', {
      totpCode: generateTotpCode(totpSecret),
      confirm: 'RESET OPERATIONS',
    });
    assert.equal(res.status, 200);
    const body = (await res.json()) as { snapshot: string | null };
    assert.ok(body.snapshot && body.snapshot.startsWith('pre-before-reset-'));
    assert.deepEqual(loadDb().orders, []);
    assert.equal(loadDb().users.some((u) => u.ownerAccount), true);
  });

  it('rejects an import that would lock the owner out', async () => {
    const data = buildExport(loadDb());
    (data.users as StoredUser[]) = (data.users as StoredUser[]).filter((u) => !u.ownerAccount);
    const res = await call('/api/owner/import/validate', { totpCode: generateTotpCode(totpSecret), data });
    const body = (await res.json()) as { valid: boolean; errors: string[] };
    assert.equal(body.valid, false);
    assert.match(body.errors.join(' '), /owner account/);
  });

  it('validates a complete export as importable', async () => {
    const data = buildExport(loadDb());
    const res = await call('/api/owner/import/validate', { totpCode: generateTotpCode(totpSecret), data });
    assert.equal(((await res.json()) as { valid: boolean }).valid, true);
  });
});

describe('Stage 4: pure data rules', () => {
  const base = (): Partial<OdsDatabase> => ({});

  it('reports missing sections instead of silently importing partial data', () => {
    const check = checkImport({ siteConfig: {} }, 'owner@example.com');
    assert.ok(check.errors.some((e) => e.startsWith('Missing section: services')));
    assert.equal(check.db, null);
  });

  it('rejects non-object input outright', () => {
    assert.equal(checkImport('nope', 'a@b.co').db, null);
    assert.equal(checkImport([], 'a@b.co').db, null);
  });

  it('clears operational records and the files they point to', () => {
    const db = {
      orders: [{ id: 'o1' }], documents: [], invoices: [{ id: 'i1' }], inquiries: [],
      notifications: [], aiLogs: [], aiRequests: [], pendingSignups: [],
      files: [{ id: 'f1', storageKey: 'does-not-exist.bin' }],
      services: [{ id: 's1' }], users: [{ id: 'u1' }],
    } as unknown as OdsDatabase;
    const removed = resetOperations(db);
    assert.equal(removed.orders, 1);
    assert.equal(removed.files, 1);
    assert.deepEqual(db.orders, []);
    assert.deepEqual(db.files, []);
    assert.equal((db.services as unknown[]).length, 1, 'services are kept');
    assert.equal((db.users as unknown[]).length, 1, 'users are kept');
    void base;
  });

  it('makes the earliest admin the owner when no owner exists yet', () => {
    const users = [
      { id: 'c', role: 'customer', createdAt: '2026-01-01' },
      { id: 'a2', role: 'admin', createdAt: '2026-03-01' },
      { id: 'a1', role: 'admin', createdAt: '2026-02-01' },
    ] as unknown as StoredUser[];
    ensureOwnerAccount(users);
    assert.equal(users.find((u) => u.id === 'a1')?.ownerAccount, true);
    assert.notEqual(users.find((u) => u.id === 'a2')?.ownerAccount, true);
  });
});
