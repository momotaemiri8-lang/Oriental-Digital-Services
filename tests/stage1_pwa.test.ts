import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ods-pwa-'));
process.env.ODS_DATA_FILE = path.join(tmpDir, 'pwa-ods-data.json');
process.env.NODE_ENV = 'test';

import type { Server } from 'node:http';
import { createApp } from '../server.ts';

describe('Stage 1: PWA, device policy and service worker contracts', () => {
  let server: Server;
  let baseUrl = '';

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

  it('allows camera for same origin only, keeps microphone and geolocation blocked', async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    const policy = res.headers.get('permissions-policy') ?? '';
    assert.match(policy, /camera=\(self\)/);
    assert.match(policy, /microphone=\(\)/);
    assert.match(policy, /geolocation=\(\)/);
  });

  it('serves sw.js revalidated and scoped to the site root', async () => {
    const res = await fetch(`${baseUrl}/sw.js`);
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type') ?? '', /javascript/);
    assert.equal(res.headers.get('cache-control'), 'no-cache');
    assert.equal(res.headers.get('service-worker-allowed'), '/');
  });

  it('serves a manifest with standalone display and maskable icon', async () => {
    const res = await fetch(`${baseUrl}/manifest.webmanifest`);
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type') ?? '', /manifest\+json/);
    const manifest = (await res.json()) as { display: string; icons: Array<{ purpose: string }> };
    assert.equal(manifest.display, 'standalone');
    assert.ok(manifest.icons.some((i) => i.purpose === 'maskable'));
  });

  it('service worker source never caches or intercepts API or utility proxy routes', () => {
    const src = fs.readFileSync(path.resolve('public/sw.js'), 'utf8');
    assert.match(src, /'\/api\/'/);
    assert.match(src, /'\/mail'/);
    assert.match(src, /req\.method !== 'GET'/);
  });
});
