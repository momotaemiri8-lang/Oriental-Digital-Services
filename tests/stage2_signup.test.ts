import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ods-signup-'));
process.env.ODS_DATA_FILE = path.join(tmpDir, 'signup-ods-data.json');
process.env.NODE_ENV = 'test';

import type { Server } from 'node:http';
import { createApp } from '../server.ts';
import { peekOtpForTest, peekPuzzleAnswer } from '../server/signupVerification.ts';

const json = { 'Content-Type': 'application/json' };

describe('Stage 2: puzzle + email code sign-up', () => {
  let server: Server;
  let base = '';

  before(async () => {
    const app = createApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        base = `http://127.0.0.1:${typeof addr === 'object' && addr ? addr.port : 0}`;
        resolve();
      });
    });
  });

  after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('closes the old direct registration endpoint', async () => {
    const res = await fetch(`${base}/api/auth/register`, { method: 'POST', headers: json, body: '{}' });
    assert.equal(res.status, 410);
  });

  it('serves a puzzle without revealing the answer', async () => {
    const res = await fetch(`${base}/api/auth/puzzle`);
    const body = (await res.json()) as { challengeId: string; tiles: unknown[]; prompt: string };
    assert.equal(body.tiles.length, 9);
    assert.match(body.prompt, /^Select all [34] /);
    assert.equal('answer' in body, false);
    assert.ok(peekPuzzleAnswer(body.challengeId)!.length >= 3);
  });

  it('rejects a wrong selection and still accepts the right one afterwards', async () => {
    const { challengeId } = (await (await fetch(`${base}/api/auth/puzzle`)).json()) as { challengeId: string };
    const answer = peekPuzzleAnswer(challengeId)!;
    const wrong = [0, 1, 2, 3, 4, 5, 6, 7, 8].filter((i) => !answer.includes(i)).slice(0, 1);
    const payload = (selected: number[]) =>
      JSON.stringify({ name: 'Puzzle Tester', email: 'puzzle@example.com', phone: '', password: 'GoodPass123', challengeId, selected });
    const bad = await fetch(`${base}/api/auth/signup/start`, { method: 'POST', headers: json, body: payload(wrong) });
    assert.equal(bad.status, 400);
    const good = await fetch(`${base}/api/auth/signup/start`, { method: 'POST', headers: json, body: payload(answer) });
    assert.equal(good.status, 202);
  });

  it('refuses passwords without a letter and a number', async () => {
    const { challengeId } = (await (await fetch(`${base}/api/auth/puzzle`)).json()) as { challengeId: string };
    const res = await fetch(`${base}/api/auth/signup/start`, {
      method: 'POST',
      headers: json,
      body: JSON.stringify({ name: 'Weak Pass', email: 'weak@example.com', phone: '', password: 'abcdefgh', challengeId, selected: [0] }),
    });
    assert.equal(res.status, 400);
    assert.match(((await res.json()) as { error: string }).error, /letter and one number/);
  });

  it('creates no account until the code is confirmed, then locks out after repeated wrong codes', async () => {
    const email = 'lockout@example.com';
    const { challengeId } = (await (await fetch(`${base}/api/auth/puzzle`)).json()) as { challengeId: string };
    const start = await fetch(`${base}/api/auth/signup/start`, {
      method: 'POST',
      headers: json,
      body: JSON.stringify({
        name: 'Lock Out', email, phone: '', password: 'LockPass123', challengeId,
        selected: peekPuzzleAnswer(challengeId)!,
      }),
    });
    assert.equal(start.status, 202);
    const { pendingId } = (await start.json()) as { pendingId: string };
    const real = peekOtpForTest(email);
    assert.match(real, /^\d{6}$/);

    const notYet = await fetch(`${base}/api/auth/login`, {
      method: 'POST',
      headers: json,
      body: JSON.stringify({ email, password: 'LockPass123' }),
    });
    assert.equal(notYet.status, 401, 'no account exists before the code is confirmed');

    const wrongCode = real === '000000' ? '111111' : '000000';
    for (let i = 0; i < 5; i++) {
      await fetch(`${base}/api/auth/signup/verify`, {
        method: 'POST', headers: json, body: JSON.stringify({ pendingId, code: wrongCode }),
      });
    }
    const afterLockout = await fetch(`${base}/api/auth/signup/verify`, {
      method: 'POST', headers: json, body: JSON.stringify({ pendingId, code: real }),
    });
    assert.notEqual(afterLockout.status, 201, 'a locked sign-up cannot be completed');
  });

  it('completes sign-up with the correct code and then allows sign-in', async () => {
    const email = 'complete@example.com';
    const { challengeId } = (await (await fetch(`${base}/api/auth/puzzle`)).json()) as { challengeId: string };
    const start = await fetch(`${base}/api/auth/signup/start`, {
      method: 'POST',
      headers: json,
      body: JSON.stringify({
        name: 'Complete Me', email, phone: '', password: 'Complete123', challengeId,
        selected: peekPuzzleAnswer(challengeId)!,
      }),
    });
    const { pendingId } = (await start.json()) as { pendingId: string };
    const verify = await fetch(`${base}/api/auth/signup/verify`, {
      method: 'POST', headers: json, body: JSON.stringify({ pendingId, code: peekOtpForTest(email) }),
    });
    assert.equal(verify.status, 201);
    const login = await fetch(`${base}/api/auth/login`, {
      method: 'POST', headers: json, body: JSON.stringify({ email, password: 'Complete123' }),
    });
    assert.equal(login.status, 200);
  });
});
