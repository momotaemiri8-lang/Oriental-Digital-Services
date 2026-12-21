import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
/** Uploads sit beside the data file, so one persistent disk covers both. */
function uploadDir(): string {
  const dataFile = process.env.ODS_DATA_FILE
    ? path.resolve(process.env.ODS_DATA_FILE)
    : path.resolve(__dirname, '..', 'data', 'ods-data.json');
  return path.join(path.dirname(dataFile), 'uploads');
}

function ensureUploadDir(): void {
  if (!fs.existsSync(uploadDir())) {
    fs.mkdirSync(uploadDir(), { recursive: true });
  }
}

export function isCloudStorageConfigured(): boolean {
  return Boolean(
    process.env.S3_BUCKET?.trim() &&
      process.env.S3_ACCESS_KEY_ID?.trim() &&
      process.env.S3_SECRET_ACCESS_KEY?.trim()
  );
}

// Magic-byte file signature inspection to reject disguised HTML/SVG/executables
export function detectSafeMime(buffer: Buffer, originalName: string): string | null {
  if (buffer.length < 4) return null;

  // Reject HTML / SVG / XML scripts regardless of declared extension or MIME
  const headText = buffer.subarray(0, 256).toString('utf8').trimStart().toLowerCase();
  if (
    headText.startsWith('<!doctype') ||
    headText.startsWith('<html') ||
    headText.startsWith('<svg') ||
    headText.startsWith('<?xml') ||
    headText.startsWith('<script')
  ) {
    return null;
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'image/jpeg';
  // PNG: 89 50 4E 47
  if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) return 'image/png';
  // WebP: RIFF....WEBP
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  // PDF: %PDF-
  if (buffer.subarray(0, 5).toString('ascii') === '%PDF-') return 'application/pdf';
  // ZIP / DOCX / XLSX: PK\x03\x04
  if (buffer[0] === 0x50 && buffer[1] === 0x4b && buffer[2] === 0x03 && buffer[3] === 0x04) {
    const ext = path.extname(originalName).toLowerCase();
    if (ext === '.docx') return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    if (ext === '.xlsx') return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    return 'application/zip';
  }
  // Plain text
  const ext = path.extname(originalName).toLowerCase();
  if (ext === '.txt' && !buffer.includes(0x00)) return 'text/plain';

  return null;
}

export function sanitizeOriginalName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, '_').replace(/_{2,}/g, '_').slice(0, 96) || 'file';
}

export function saveLocalFile(buffer: Buffer): string {
  ensureUploadDir();
  const storageKey = `${crypto.randomUUID()}.bin`;
  const target = path.resolve(uploadDir(), storageKey);
  if (!target.startsWith(uploadDir())) {
    throw new Error('Invalid storage path.');
  }
  fs.writeFileSync(target, buffer);
  return storageKey;
}

export function readLocalFile(storageKey: string): Buffer | null {
  const safeName = path.basename(storageKey);
  const target = path.resolve(uploadDir(), safeName);
  if (!target.startsWith(uploadDir()) || !fs.existsSync(target)) return null;
  return fs.readFileSync(target);
}

export function deleteLocalFile(storageKey: string): void {
  const safeName = path.basename(storageKey);
  const target = path.resolve(uploadDir(), safeName);
  if (target.startsWith(uploadDir()) && fs.existsSync(target)) {
    fs.unlinkSync(target);
  }
}
