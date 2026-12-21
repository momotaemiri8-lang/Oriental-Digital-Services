import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

/** Every image slot the frontend ships with. Must match src/assets/media.ts (tested). */
export const BUILTIN_MEDIA_KEYS = [
  'luxHeroStudio', 'luxDesignBranding', 'luxPhotoEditing', 'luxDocumentPrep',
  'luxShippingCustoms', 'luxTravelFlights', 'heroAgency', 'obHeroStudio',
  'obPrintStationery', 'obEditorialPoster', 'obPortraitRetouch', 'portfolioFlyer',
  'portfolioBrand', 'showcasePhoto', 'showcaseDocTravel',
] as const;

export interface MediaEntry {
  url: string;
  file: string;
  alt: string;
  width: number | null;
  height: number | null;
  custom: boolean;
  updatedAt: string;
}

type Library = Record<string, MediaEntry>;

const FILE_PATTERN = /^[a-f0-9-]{36}\.(jpg|png|webp)$/;
const EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

export function isAllowedImageMime(mime: string | null | undefined): mime is string {
  return Boolean(mime) && Object.prototype.hasOwnProperty.call(EXT, mime as string);
}

export function isBuiltinMediaKey(key: string): boolean {
  return (BUILTIN_MEDIA_KEYS as readonly string[]).includes(key);
}

/** Built-in slot names, or custom keys issued by this module (c- + 12 hex). */
export function isKnownMediaKey(key: string): boolean {
  return isBuiltinMediaKey(key) || /^c-[a-f0-9]{12}$/.test(key);
}

export function isMediaFileName(name: string): boolean {
  return FILE_PATTERN.test(name);
}

/** Resolved per call so tests and deployments can point ODS_DATA_FILE elsewhere. */
export function mediaDir(): string {
  const dataFile = process.env.ODS_DATA_FILE || path.resolve(process.cwd(), 'data', 'ods-data.json');
  return path.join(path.dirname(dataFile), 'media');
}

export function mediaFilePath(name: string): string {
  return path.join(mediaDir(), name);
}

function libraryFile(): string {
  return path.join(mediaDir(), 'library.json');
}

function loadLibrary(): Library {
  try {
    const parsed = JSON.parse(fs.readFileSync(libraryFile(), 'utf8'));
    return parsed && typeof parsed === 'object' ? (parsed as Library) : {};
  } catch {
    return {};
  }
}

function saveLibrary(lib: Library): void {
  fs.mkdirSync(mediaDir(), { recursive: true });
  const tmp = `${libraryFile()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(lib, null, 2));
  fs.renameSync(tmp, libraryFile());
}

function removeFileQuietly(file: string): void {
  if (!isMediaFileName(file)) return;
  try {
    fs.unlinkSync(mediaFilePath(file));
  } catch {
    // already gone
  }
}

/** Reads pixel size from PNG, JPEG and WebP headers without an image library. */
export function readImageSize(buf: Buffer, mime: string): { width: number; height: number } | null {
  try {
    if (mime === 'image/png' && buf.length >= 24 && buf.toString('ascii', 12, 16) === 'IHDR') {
      return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
    }
    if (mime === 'image/jpeg') {
      let i = 2;
      while (i + 9 < buf.length) {
        if (buf[i] !== 0xff) { i++; continue; }
        const marker = buf[i + 1];
        if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
          return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
        }
        i += 2 + buf.readUInt16BE(i + 2);
      }
      return null;
    }
    if (mime === 'image/webp' && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') {
      const fourcc = buf.toString('ascii', 12, 16);
      if (fourcc === 'VP8X') return { width: 1 + buf.readUIntLE(24, 3), height: 1 + buf.readUIntLE(27, 3) };
      if (fourcc === 'VP8 ') return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
      if (fourcc === 'VP8L') {
        const bits = buf.readUInt32LE(21);
        return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
      }
    }
  } catch {
    return null;
  }
  return null;
}

/** Public view: what the storefront needs to render, nothing internal. */
export function publicMediaLibrary(): Record<string, Pick<MediaEntry, 'url' | 'alt' | 'width' | 'height' | 'custom'>> {
  const out: Record<string, Pick<MediaEntry, 'url' | 'alt' | 'width' | 'height' | 'custom'>> = {};
  for (const [key, e] of Object.entries(loadLibrary())) {
    out[key] = { url: e.url, alt: e.alt, width: e.width, height: e.height, custom: e.custom };
  }
  return out;
}

export function listMediaAdmin() {
  const lib = loadLibrary();
  const builtin = BUILTIN_MEDIA_KEYS.map((key) => ({
    key,
    custom: false,
    overridden: Object.prototype.hasOwnProperty.call(lib, key),
    entry: Object.prototype.hasOwnProperty.call(lib, key) ? lib[key] : null,
  }));
  const customs = Object.entries(lib)
    .filter(([key]) => !isBuiltinMediaKey(key))
    .map(([key, entry]) => ({ key, custom: true, overridden: false, entry }));
  return [...builtin, ...customs];
}

/** Stores an image. With a built-in key it replaces that slot; otherwise it creates a custom key. */
export function saveMediaUpload(input: { buffer: Buffer; mime: string; key?: string; alt: string }): {
  key: string;
  entry: MediaEntry;
} {
  const lib = loadLibrary();
  const key = input.key && isKnownMediaKey(input.key) ? input.key : `c-${crypto.randomBytes(6).toString('hex')}`;
  const file = `${crypto.randomUUID()}.${EXT[input.mime]}`;
  const size = readImageSize(input.buffer, input.mime);
  fs.mkdirSync(mediaDir(), { recursive: true });
  fs.writeFileSync(mediaFilePath(file), input.buffer, { flag: 'wx' });
  const previous = Object.prototype.hasOwnProperty.call(lib, key) ? lib[key] : undefined;
  const entry: MediaEntry = {
    url: `/media/${file}`,
    file,
    alt: input.alt,
    width: size?.width ?? null,
    height: size?.height ?? null,
    custom: !isBuiltinMediaKey(key),
    updatedAt: new Date().toISOString(),
  };
  lib[key] = entry;
  saveLibrary(lib);
  if (previous) removeFileQuietly(previous.file);
  return { key, entry };
}

export function setMediaAlt(key: string, alt: string): MediaEntry | null {
  const lib = loadLibrary();
  if (!Object.prototype.hasOwnProperty.call(lib, key)) return null;
  lib[key] = { ...lib[key], alt, updatedAt: new Date().toISOString() };
  saveLibrary(lib);
  return lib[key];
}

/** Built-in key: reverts the slot to the bundled image. Custom key: deletes it. */
export function removeMedia(key: string): boolean {
  const lib = loadLibrary();
  if (!Object.prototype.hasOwnProperty.call(lib, key)) return false;
  const { file } = lib[key];
  delete lib[key];
  saveLibrary(lib);
  removeFileQuietly(file);
  return true;
}
