import { registerViaSignup } from './signupHelper.ts';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';

// Point server storage at an isolated temp database before importing store/app
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ods-test-'));
const tmpDbPath = path.join(tmpDir, 'test-ods-data.json');
process.env.ODS_DATA_FILE = tmpDbPath;
process.env.NODE_ENV = 'test';

import type { Server } from 'node:http';
import { createApp } from '../server.ts';
import { hasPermission } from '../server/permissions.ts';
import { detectSafeMime, sanitizeOriginalName } from '../server/storage.ts';
import {
  countBackups,
  hashPassword,
  loadDb,
  saveDb,
  stripInternalFieldsForCustomer,
  verifyPassword,
} from '../server/store.ts';
import {
  generateBackupCodes,
  generateTotpCode,
  generateTotpSecret,
  hashToken,
  verifyTotpCode,
} from '../server/totp.ts';
import { registerSchema, travelQuoteSchema } from '../server/validation.ts';

describe('Security & Core Utilities', () => {
  it('hashes and verifies passwords with scrypt timing-safe check', () => {
    const { salt, hash } = hashPassword('Str0ng!Passphrase');
    assert.ok(verifyPassword('Str0ng!Passphrase', salt, hash));
    assert.equal(verifyPassword('WrongPass', salt, hash), false);
  });

  it('generates and validates RFC 6238 TOTP codes and backup codes', () => {
    const secret = generateTotpSecret();
    const code = generateTotpCode(secret);
    assert.match(code, /^\d{6}$/);
    assert.equal(verifyTotpCode(secret, code), true);
    assert.equal(verifyTotpCode(secret, '000000') && code !== '000000', false);
    const backup = generateBackupCodes(4);
    assert.equal(backup.plain.length, 4);
    assert.equal(hashToken(backup.plain[0]), backup.hashes[0]);
  });

  it('enforces RBAC permission matrix cleanly', () => {
    assert.equal(hasPermission('customer', 'orders:own'), true);
    assert.equal(hasPermission('customer', 'orders:read_all'), false);
    assert.equal(hasPermission('customer', 'services:manage'), false);
    assert.equal(hasPermission('staff', 'orders:fulfill'), true);
    assert.equal(hasPermission('staff', 'users:manage'), false);
    assert.equal(hasPermission('admin', 'users:manage'), true);
    assert.equal(hasPermission('admin', 'audit:read'), true);
  });

  it('rejects disguised HTML, SVG, and script uploads via magic-byte inspection', () => {
    assert.equal(detectSafeMime(Buffer.from('<svg onload=alert(1)></svg>'), 'logo.svg'), null);
    assert.equal(detectSafeMime(Buffer.from('<!DOCTYPE html><html>'), 'fake.png'), null);
    assert.equal(detectSafeMime(Buffer.from('<script>alert(1)</script>'), 'doc.pdf'), null);
    assert.equal(
      detectSafeMime(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), 'real.png'),
      'image/png'
    );
    assert.equal(
      detectSafeMime(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]), 'photo.jpg'),
      'image/jpeg'
    );
    assert.equal(detectSafeMime(Buffer.from('%PDF-1.7\n'), 'brief.pdf'), 'application/pdf');
    assert.equal(sanitizeOriginalName('../../etc/passwd'), '.._.._etc_passwd');
  });

  it('validates registration and travel quote Zod schemas', () => {
    assert.equal(
      registerSchema.safeParse({ name: 'Ada', email: 'bad-email', password: 'short' }).success,
      false
    );
    assert.equal(
      registerSchema.safeParse({
        name: 'Ada Okafor',
        email: 'ada@example.com',
        phone: '+2348000000000',
        password: 'ValidPassword123',
      }).success,
      true
    );
    assert.equal(
      travelQuoteSchema.safeParse({ options: [], validUntil: '2027-01-01' }).success,
      false
    );
  });

  it('persists atomically and creates rotating backups', () => {
    const db = loadDb();
    saveDb(db);
    saveDb(db);
    assert.ok(fs.existsSync(tmpDbPath));
    assert.ok(countBackups() >= 1);
  });

  it('strips internal staff notes from customer order payloads', () => {
    const stripped = stripInternalFieldsForCustomer({
      id: 'ord_1',
      reference: 'ODS-1',
      userId: 'u1',
      customerName: 'Test',
      customerEmail: 't@example.com',
      serviceId: 's1',
      serviceTitle: 'Event Flyers',
      category: 'design',
      status: 'in_review',
      amountNgn: 15000,
      details: {},
      attachments: [],
      messages: [],
      internalNotes: [
        { id: 'n1', authorId: 's1', authorName: 'Staff', text: 'PRIVATE NOTE', createdAt: new Date().toISOString() },
      ],
      revisionCount: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    assert.equal(stripped.internalNotes, undefined);
  });
});

describe('API Security, Binary Lock, Consent & IDOR Isolation', () => {
  let server: Server;
  let baseUrl = '';
  let customerAToken = '';
  let customerBToken = '';
  let adminToken = '';
  let orderAId = '';

  before(async () => {
    const app = createApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        const port = typeof addr === 'object' && addr ? addr.port : 0;
        baseUrl = `http://127.0.0.1:${port}`;
        resolve();
      });
    });
  });

  after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('hides unpublished Binary placeholders and system instructions on /api/public/bootstrap', async () => {
    const res = await fetch(`${baseUrl}/api/public/bootstrap`);
    assert.equal(res.status, 200);
    const data = (await res.json()) as {
      services: Array<{ title: string }>;
      siteConfig: { aiSystemInstructions: string };
      features: Record<string, boolean>;
    };
    const serialized = JSON.stringify(data.services).toLowerCase();
    assert.equal(serialized.includes('binary documents'), false);
    assert.equal(serialized.includes('binary id card'), false);
    assert.equal(data.siteConfig.aiSystemInstructions, '');
    assert.ok(data.features && typeof data.features.onlinePaymentsEnabled === 'boolean');
  });

  it('returns 401 on unauthenticated protected endpoints', async () => {
    const r1 = await fetch(`${baseUrl}/api/orders`);
    const r2 = await fetch(`${baseUrl}/api/admin/overview`);
    const r3 = await fetch(`${baseUrl}/api/admin/system-status`);
    assert.equal(r1.status, 401);
    assert.equal(r2.status, 401);
    assert.equal(r3.status, 401);
  });

  it('registers two customers, enforces IDOR denial, and blocks head-swap without consent', async () => {
    const regA = await registerViaSignup(baseUrl, {
        name: 'Customer Alpha',
        email: 'alpha@example.com',
        phone: '+2348011111111',
        password: 'AlphaPassword123',
      });
    assert.equal(regA.status, 201);
    customerAToken = ((await regA.json()) as { token: string }).token;

    const regB = await registerViaSignup(baseUrl, {
        name: 'Customer Beta',
        email: 'beta@example.com',
        phone: '+2348022222222',
        password: 'BetaPassword123',
      });
    assert.equal(regB.status, 201);
    customerBToken = ((await regB.json()) as { token: string }).token;

    // Customer A creates valid flyer order
    const ordRes = await fetch(`${baseUrl}/api/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${customerAToken}`,
      },
      body: JSON.stringify({
        serviceId: 'srv_event_flyers',
        details: { title: 'Summit 2027' },
      }),
    });
    assert.equal(ordRes.status, 201);
    orderAId = ((await ordRes.json()) as { order: { id: string } }).order.id;

    // Customer B cannot read/message/cancel Customer A's order
    const idorMsg = await fetch(`${baseUrl}/api/orders/${orderAId}/message`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${customerBToken}`,
      },
      body: JSON.stringify({ text: 'Unauthorized intrusion' }),
    });
    assert.equal(idorMsg.status, 403);

    const idorCancel = await fetch(`${baseUrl}/api/orders/${orderAId}/cancel`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${customerBToken}` },
    });
    assert.equal(idorCancel.status, 404);

    // Head swap without explicit consent must be rejected server-side
    const headSwapFail = await fetch(`${baseUrl}/api/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${customerAToken}`,
      },
      body: JSON.stringify({
        serviceId: 'srv_head_swap',
        details: { consentConfirmed: 'false' },
      }),
    });
    assert.equal(headSwapFail.status, 400);
  });

  it('claims admin, locks unpublished Binary placeholder, and strips internalNotes from customer view', async () => {
    const claimRes = await fetch(`${baseUrl}/api/auth/claim-admin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Owner Admin',
        email: 'owner@example.com',
        password: 'AdminPassword1234',
      }),
    });
    assert.equal(claimRes.status, 201);
    adminToken = ((await claimRes.json()) as { token: string }).token;

    // Customer cannot access admin overview
    const forbid = await fetch(`${baseUrl}/api/admin/overview`, {
      headers: { Authorization: `Bearer ${customerAToken}` },
    });
    assert.equal(forbid.status, 403);

    // Trying to publish pending_confirmation placeholder without confirmPlaceholder flag fails
    const adminServicesRes = await fetch(`${baseUrl}/api/admin/services`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const adminServices = ((await adminServicesRes.json()) as { services: Array<{ id: string; status: string }> }).services;
    const placeholder = adminServices.find((s) => s.status === 'pending_confirmation');
    assert.ok(placeholder, 'Expected at least one pending_confirmation placeholder');

    const blockedPublish = await fetch(`${baseUrl}/api/admin/services/${placeholder.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ published: true }),
    });
    assert.equal(blockedPublish.status, 400);

    // Staff adds internal note; Customer A must NEVER see internalNotes
    const noteRes = await fetch(`${baseUrl}/api/staff/orders/${orderAId}/internal-note`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ text: 'Internal margin & QA note' }),
    });
    assert.equal(noteRes.status, 200);

    const custOrdersRes = await fetch(`${baseUrl}/api/orders`, {
      headers: { Authorization: `Bearer ${customerAToken}` },
    });
    const custOrders = ((await custOrdersRes.json()) as { orders: Array<{ id: string; internalNotes?: unknown }> }).orders;
    const matched = custOrders.find((o) => o.id === orderAId);
    assert.ok(matched);
    assert.equal(matched.internalNotes, undefined);
  });
});
