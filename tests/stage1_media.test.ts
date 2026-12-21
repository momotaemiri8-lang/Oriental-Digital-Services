import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ods-media-'));
process.env.ODS_DATA_FILE = path.join(tmpDir, 'media-ods-data.json');
process.env.NODE_ENV = 'test';

import {
  BUILTIN_MEDIA_KEYS,
  isKnownMediaKey,
  isMediaFileName,
  listMediaAdmin,
  mediaDir,
  publicMediaLibrary,
  readImageSize,
  removeMedia,
  saveMediaUpload,
  setMediaAlt,
} from '../server/mediaLibrary.ts';

// Minimal valid PNG header (IHDR) for 640x480
const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.from([0, 0, 0, 13]),
  Buffer.from('IHDR'),
  Buffer.from([0, 0, 0x02, 0x80, 0, 0, 0x01, 0xe0]),
  Buffer.alloc(8),
]);

describe('Stage 1: media library', () => {
  after(() => fs.rmSync(tmpDir, { recursive: true, force: true }));

  it('built-in keys match the frontend bundle exactly', () => {
    const src = fs.readFileSync(path.resolve('src/assets/media.ts'), 'utf8');
    const block = src.slice(src.indexOf('export const MEDIA = {'), src.indexOf('} as const;'));
    const frontendKeys = [...block.matchAll(/^\s+(\w+): \w+,$/gm)].map((m) => m[1]).sort();
    assert.deepEqual([...BUILTIN_MEDIA_KEYS].sort(), frontendKeys);
  });

  it('reads PNG and JPEG pixel sizes from headers', () => {
    assert.deepEqual(readImageSize(png, 'image/png'), { width: 640, height: 480 });
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x01, 0xe0, 0x02, 0x80, 0, 0]);
    assert.deepEqual(readImageSize(jpeg, 'image/jpeg'), { width: 640, height: 480 });
    assert.equal(readImageSize(Buffer.from('nope'), 'image/png'), null);
  });

  it('rejects unsafe file names and unknown keys', () => {
    assert.equal(isMediaFileName('../../etc/passwd'), false);
    assert.equal(isMediaFileName('a1b2c3d4-e5f6-7890-abcd-ef1234567890.png'), true);
    assert.equal(isKnownMediaKey('luxHeroStudio'), true);
    assert.equal(isKnownMediaKey('__proto__'), false);
    assert.equal(isKnownMediaKey('c-0123456789ab'), true);
  });

  it('replaces a bundled slot, edits alt text, then reverts on delete', () => {
    const { key, entry } = saveMediaUpload({ buffer: png, mime: 'image/png', key: 'luxHeroStudio', alt: 'Old' });
    assert.equal(key, 'luxHeroStudio');
    assert.equal(entry.width, 640);
    assert.ok(fs.existsSync(path.join(mediaDir(), entry.file)));
    assert.equal(publicMediaLibrary().luxHeroStudio.url, entry.url);

    assert.equal(setMediaAlt('luxHeroStudio', 'New alt')?.alt, 'New alt');
    assert.equal(setMediaAlt('luxDesignBranding', 'x'), null, 'no upload means nothing to edit');

    assert.equal(removeMedia('luxHeroStudio'), true);
    assert.equal(fs.existsSync(path.join(mediaDir(), entry.file)), false);
    assert.equal(publicMediaLibrary().luxHeroStudio, undefined);
  });

  it('creates custom keys and lists them alongside bundled slots', () => {
    const { key } = saveMediaUpload({ buffer: png, mime: 'image/png', alt: 'Custom' });
    assert.match(key, /^c-[a-f0-9]{12}$/);
    const listing = listMediaAdmin();
    assert.equal(listing.length, BUILTIN_MEDIA_KEYS.length + 1);
    assert.equal(listing.find((i) => i.key === key)?.custom, true);
    assert.equal(removeMedia(key), true);
  });
});
