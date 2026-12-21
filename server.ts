import compression from 'compression';
import crypto from 'crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import helmet from 'helmet';
import multer from 'multer';
import { buildExport, checkImport, countRecords, resetOperations } from './server/dataControl';
import { confirmTotp, isOwnerUser, requireOwnerSession } from './server/owner';
import { listBackupFiles, snapshotBeforeChange, ensureOwnerAccount } from './server/store';
import type { PendingSignup } from './server/store';
import {
  OTP_MAX_ATTEMPTS,
  OTP_TTL_MS,
  RESEND_COOLDOWN_MS,
  createPuzzle,
  generateOtp,
  hashOtp,
  recordOtpForTest,
  verifyOtpHash,
  verifyPuzzle,
} from './server/signupVerification';
import { signupResendSchema, signupStartSchema, signupVerifySchema } from './server/validation';
import {
  isAllowedImageMime,
  isBuiltinMediaKey,
  isKnownMediaKey,
  isMediaFileName,
  listMediaAdmin,
  mediaFilePath,
  publicMediaLibrary,
  removeMedia,
  saveMediaUpload,
  setMediaAlt,
} from './server/mediaLibrary';
import path from 'path';
import { fileURLToPath } from 'url';
import { isLiveFlightApiConfigured, searchFlightOffers } from './server/flights.ts';
import {
  runAssistantChat,
  runDesignBrief,
  runDocumentDraft,
  runPhotoEditPlan,
  type ChatHistoryTurn,
  AiServiceError,
} from './server/gemini.ts';
import { logger } from './server/logger.ts';
import { isEmailDeliveryEnabled, sendBrandedEmail } from './server/mailer.ts';
import {
  cleanRecord,
  cleanString,
  clearSessionCookie,
  createPersistedSession,
  isValidHttpUrl,
  requireAuth,
  requirePermission,
  resolveSession,
  setSessionCookie,
  type AuthedRequest,
} from './server/middleware.ts';
import {
  getActivePaymentProvider,
  initializePaystackPayment,
  verifyPaystackSignature,
  verifyPaystackTransaction,
} from './server/payments.ts';
import {
  clearLoginFailures,
  createRateLimiter,
  isLoginLocked,
  recordLoginFailure,
} from './server/rateLimit.ts';
import {
  deleteLocalFile,
  detectSafeMime,
  isCloudStorageConfigured,
  readLocalFile,
  sanitizeOriginalName,
  saveLocalFile,
} from './server/storage.ts';
import {
  generateAndStoreDocumentPdf,
  normalizeWatermarkConfig,
  renderDocumentPdfBuffer,
} from './server/pdfGenerator.ts';
import {
  addAuditLog,
  addNotification,
  countBackups,
  generateId,
  generateRef,
  hashPassword,
  loadDb,
  revokeUserSessions,
  sanitizeUser,
  saveDb,
  stripInternalFieldsForCustomer,
  verifyPassword,
  type CustomerDocument,
  type DocumentTemplate,
  type InvoiceRecord,
  type OdsDatabase,
  type OrderStatus,
  type PaymentMethodConfig,
  type PaymentMethodType,
  type ServiceCategory,
  type StoredUser,
  type UserRole,
  type WatermarkConfig,
} from './server/store.ts';
import {
  buildOtpAuthUri,
  generateBackupCodes,
  generateTotpSecret,
  hashToken,
  verifyTotpCode,
} from './server/totp.ts';
import {
  claimAdminSchema,
  contactInquirySchema,
  createOrderSchema,
  flightSearchSchema,
  forgotPasswordSchema,
  loginSchema,
  mfaChallengeSchema,
  mfaDisableSchema,
  mfaVerifySchema,
  registerSchema,
  resetPasswordSchema,
  travelQuoteSchema,
  verifyEmailConfirmSchema,
} from './server/validation.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MAIL_UPSTREAM = 'https://api.mail.tm';
const UPSTREAM_TIMEOUT_MS = 12_000;
const STARTED_AT = Date.now();

const NUMBERS_DB: Record<string, string[]> = {
  US: ['+1 202 555 0148', '+1 415 555 0192', '+1 646 555 0135'],
  GB: ['+44 7700 900412', '+44 7700 900871'],
  CA: ['+1 416 555 0174', '+1 604 555 0129'],
  NL: ['+31 6 12345678', '+31 6 87654321'],
  FR: ['+33 6 12 34 56 78', '+33 6 98 76 54 32'],
  DE: ['+49 151 23456789', '+49 170 98765432'],
};

const ID_PATTERN = /^[a-zA-Z0-9_-]{1,128}$/;
const ALLOWED_PHOTO_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const VALID_ORDER_STATUSES = new Set<OrderStatus>([
  'submitted',
  'in_review',
  'in_progress',
  'revision_requested',
  'completed',
  'cancelled',
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB max per file
});

// Rate limiters
const authLimiter = createRateLimiter({
  name: 'auth',
  windowMs: 15 * 60 * 1000,
  max: 25,
  message: 'Too many authentication attempts. Please wait 15 minutes and try again.',
});
const ownerLimiter = createRateLimiter({
  name: 'owner',
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: 'Too many owner actions. Please wait before trying again.',
});
const puzzleLimiter = createRateLimiter({
  name: 'puzzle',
  windowMs: 15 * 60 * 1000,
  max: 120,
  message: 'Too many verification requests. Please wait a few minutes and try again.',
});
const aiLimiter = createRateLimiter({
  name: 'ai',
  windowMs: 60 * 1000,
  max: 20,
  message: 'Too many AI requests. Please pause briefly and try again.',
});
const mailLimiter = createRateLimiter({
  name: 'mail',
  windowMs: 60 * 1000,
  max: 45,
});
const contactLimiter = createRateLimiter({
  name: 'contact',
  windowMs: 15 * 60 * 1000,
  max: 8,
  message: 'Too many contact messages sent. Please reach out on WhatsApp for urgent help.',
});
const uploadLimiter = createRateLimiter({
  name: 'upload',
  windowMs: 60 * 1000,
  max: 20,
});

function isAllowedMailRoute(method: string, subPath: string): boolean {
  if (subPath === '/domains' && method === 'GET') return true;
  if (subPath === '/accounts' && method === 'POST') return true;
  if (subPath === '/token' && method === 'POST') return true;
  if (subPath === '/messages' && method === 'GET') return true;
  if (subPath.startsWith('/messages/')) {
    const id = subPath.slice('/messages/'.length);
    if (ID_PATTERN.test(id) && (method === 'GET' || method === 'DELETE')) return true;
  }
  return false;
}

async function handleMailProxy(req: Request, res: Response): Promise<void> {
  const rawPath = req.path.startsWith('/') ? req.path : `/${req.path}`;
  if (!isAllowedMailRoute(req.method, rawPath)) {
    res.status(404).json({ error: 'Unsupported mail endpoint.' });
    return;
  }

  let query = '';
  if (rawPath === '/messages' && req.method === 'GET' && req.query.page !== undefined) {
    const pageNum = Number(req.query.page);
    if (Number.isInteger(pageNum) && pageNum >= 1 && pageNum <= 100) query = `?page=${pageNum}`;
  }

  const targetUrl = `${MAIL_UPSTREAM}${rawPath}${query}`;
  const headers = new Headers();
  headers.set('Accept', req.header('Accept') || 'application/ld+json');
  const auth = req.header('Authorization');
  if (auth && /^Bearer\s+\S+$/i.test(auth)) headers.set('Authorization', auth);

  let body: string | undefined;
  if (req.method === 'POST') {
    headers.set('Content-Type', 'application/json');
    body = JSON.stringify(req.body ?? {});
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);
  try {
    const upstreamRes = await fetch(targetUrl, {
      method: req.method,
      headers,
      body,
      signal: controller.signal,
    });
    const contentType = upstreamRes.headers.get('content-type') || 'application/json';
    res.status(upstreamRes.status).setHeader('Content-Type', contentType);
    if (upstreamRes.status === 204) {
      res.end();
      return;
    }
    const text = await upstreamRes.text();
    res.send(text.slice(0, 1_500_000));
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    res.status(isAbort ? 504 : 502).json({
      error: isAbort
        ? 'Temporary mail provider timed out. Please try again.'
        : 'Could not reach temporary mail provider.',
    });
  } finally {
    clearTimeout(timeout);
  }
}

function handleNumbers(req: Request, res: Response): void {
  const country = String(req.query.country ?? 'US').trim().toUpperCase();
  const numbers = Object.prototype.hasOwnProperty.call(NUMBERS_DB, country) ? NUMBERS_DB[country] : [];
  res.json({ country, numbers });
}

async function handleSms(req: Request, res: Response): Promise<void> {
  const number = String(req.query.number ?? '').trim().slice(0, 32);
  const liveUrl = process.env.SMS_PROVIDER_URL?.trim();
  const liveToken = process.env.SMS_PROVIDER_TOKEN?.trim();

  if (liveUrl && isValidHttpUrl(liveUrl)) {
    try {
      const target = new URL(liveUrl);
      target.searchParams.set('number', number);
      const upstream = await fetch(target.toString(), {
        headers: liveToken ? { Authorization: `Bearer ${liveToken}` } : {},
      });
      if (upstream.ok) {
        const payload = await upstream.json();
        res.json({ ...(payload as object), mode: 'live' });
        return;
      }
    } catch {
      // Fallback transparently to preview mode notice
    }
  }

  const digits = number.replace(/\D/g, '');
  const seed = digits.slice(-4) || '0148';
  const otp1 = String(((Number(seed) * 317 + 629826) % 900000) + 100000);
  const otp2 = String(((Number(seed) * 193 + 347964) % 900000) + 100000);
  const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  res.json({
    number,
    mode: 'preview',
    messages: [
      {
        id: `msg-${seed}-1`,
        sender: 'ServiceAuth',
        text: `Your verification code is ${otp1}. Do not share this code with anyone.`,
        otp: otp1,
        time: nowTime,
        isSample: true,
      },
      {
        id: `msg-${seed}-2`,
        sender: 'CloudVerify',
        text: `Use one-time passcode ${otp2} to finish confirming your login request.`,
        otp: otp2,
        time: nowTime,
        isSample: true,
      },
    ],
  });
}

function notifyStaffAndAdmins(db: ReturnType<typeof loadDb>, title: string, message: string, assignedStaffId?: string) {
  if (assignedStaffId) {
    addNotification(db, assignedStaffId, title, message);
    return;
  }
  const team = db.users.filter((u) => u.active && (u.role === 'staff' || u.role === 'admin'));
  for (const member of team) {
    addNotification(db, member.id, title, message);
  }
}

function getTemplateEffectivePrice(
  tpl: Pick<DocumentTemplate, 'priceNgn' | 'discountPercent' | 'optionalFeeNgn'>,
  applyOptionalFee = false
): { basePriceNgn: number; discountPercent: number; optionalFeeNgn: number; totalNgn: number } {
  const basePriceNgn = Math.max(0, Math.round(Number(tpl.priceNgn) || 0));
  const discountPercent = Math.min(90, Math.max(0, Number(tpl.discountPercent) || 0));
  const discounted = Math.round(basePriceNgn * (1 - discountPercent / 100));
  const optionalFeeNgn = applyOptionalFee ? Math.max(0, Math.round(Number(tpl.optionalFeeNgn) || 0)) : 0;
  return {
    basePriceNgn,
    discountPercent,
    optionalFeeNgn,
    totalNgn: Math.max(0, discounted + optionalFeeNgn),
  };
}

function sendCustomerEmailBestEffort(
  db: OdsDatabase,
  userId: string,
  subject: string,
  heading: string,
  bodyParagraphs: string[]
) {
  if (!isEmailDeliveryEnabled()) return;
  const user = db.users.find((u) => u.id === userId);
  if (!user?.email) return;
  void sendBrandedEmail({
    to: user.email,
    subject,
    heading,
    bodyParagraphs,
  }).catch((err) => logger.warn('Email notification failed', { error: err instanceof Error ? err.message : String(err) }));
}

function finalizePaidInvoiceAndGenerateCleanDoc(
  db: OdsDatabase,
  inv: InvoiceRecord,
  actor: Pick<StoredUser, 'id' | 'name' | 'email' | 'role'> | { id: string; name: string; email: string; role: UserRole },
  verificationNote?: string
): { alreadyConfirmed: boolean; document?: CustomerDocument; cleanFileId?: string } {
  if (inv.status === 'paid' && inv.cleanDocumentTriggered) {
    const existingDoc = db.documents.find((d) => d.id === inv.documentId || d.invoiceId === inv.id);
    return {
      alreadyConfirmed: true,
      document: existingDoc,
      cleanFileId: existingDoc?.cleanPdfFileId,
    };
  }

  const now = new Date().toISOString();
  inv.status = 'paid';
  inv.verifiedBy = actor.id;
  inv.verifiedByName = actor.name;
  inv.verifiedAt = now;
  inv.updatedAt = now;
  if (typeof verificationNote === 'string' && verificationNote.trim()) {
    inv.verificationNote = cleanString(verificationNote, 400);
  }
  inv.cleanDocumentTriggered = true;

  const doc = db.documents.find((d) => d.id === inv.documentId || d.invoiceId === inv.id);
  let cleanFileId: string | undefined;

  if (doc) {
    if (!doc.cleanPdfFileId) {
      const generated = generateAndStoreDocumentPdf(db, {
        ownerId: doc.userId,
        documentId: doc.id,
        title: doc.title,
        category: doc.category,
        body: doc.content,
        disclaimer: doc.disclaimer,
        isTrialWatermarked: false,
        isDraftLegalWatermark: Boolean(doc.isDraftWatermark),
        referenceCode: inv.reference,
      });
      cleanFileId = generated.fileId;
      doc.cleanPdfFileId = generated.fileId;
      doc.cleanGeneratedAt = now;
    } else {
      cleanFileId = doc.cleanPdfFileId;
    }

    doc.paymentStatus = 'confirmed';
    doc.finalStatus = 'ready';
    doc.status = 'approved';
    doc.invoiceId = inv.id;
    doc.verifiedBy = actor.id;
    doc.verifiedByName = actor.name;
    doc.verifiedAt = now;
    if (inv.verificationNote) doc.adminVerificationNote = inv.verificationNote;
    doc.updatedAt = now;

    addNotification(
      db,
      doc.userId,
      'Payment Confirmed — Clean Document Ready',
      `Your payment (${inv.reference}) for "${doc.title}" has been confirmed. Your unwatermarked final PDF is ready to download in My Documents.`
    );
    sendCustomerEmailBestEffort(
      db,
      doc.userId,
      `Clean Document Ready — ${doc.title}`,
      'Your clean final document is ready',
      [
        `Your payment of ₦${inv.amountNgn.toLocaleString()} (Ref: ${inv.reference}) has been confirmed.`,
        `Your clean unwatermarked document "${doc.title}" is now ready to download from your Oriental Digital Services dashboard.`,
      ]
    );
  } else {
    addNotification(
      db,
      inv.userId,
      `Payment confirmed (${inv.reference})`,
      `Your payment of ₦${inv.amountNgn.toLocaleString()} has been verified.`
    );
    sendCustomerEmailBestEffort(
      db,
      inv.userId,
      `Payment Confirmed — ${inv.reference}`,
      'Payment confirmed',
      [`Your payment of ₦${inv.amountNgn.toLocaleString()} (Ref: ${inv.reference}) has been confirmed.`]
    );
  }

  addAuditLog(
    db,
    actor as StoredUser,
    'CONFIRM_PAYMENT_GENERATE_CLEAN_DOC',
    `${inv.reference} · ₦${inv.amountNgn.toLocaleString()}${doc ? ` · doc:${doc.id}` : ''}${cleanFileId ? ` · file:${cleanFileId}` : ''}`
  );

  return { alreadyConfirmed: false, document: doc, cleanFileId };
}

function sanitizePaymentMethodForPublic(m: PaymentMethodConfig): PaymentMethodConfig {
  return {
    id: m.id,
    name: m.name,
    type: m.type,
    active: m.active,
    bankName: m.bankName,
    accountName: m.accountName,
    accountNumber: m.accountNumber,
    instructions: m.instructions,
    additionalInfo: m.additionalInfo,
    gatewayProvider: m.gatewayProvider,
    requiresProof: m.requiresProof,
    order: m.order,
  };
}

/** Accepts whole numbers 1 to 5; anything else is treated as "no rating". */
function parseRating(value: unknown): number | undefined {
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 && n <= 5 ? n : undefined;
}

/** Removes sign-ups whose code window has closed; returns true if anything changed. */
function prunePendingSignups(db: { pendingSignups: PendingSignup[] }): boolean {
  const before = db.pendingSignups.length;
  db.pendingSignups = db.pendingSignups.filter((p) => p.otpExpiresAt > Date.now());
  return db.pendingSignups.length !== before;
}

async function sendSignupCode(email: string, name: string, code: string): Promise<void> {
  recordOtpForTest(email, code);
  if (!isEmailDeliveryEnabled() && process.env.NODE_ENV !== 'production') {
    logger.info('Development sign-up code (email delivery disabled)', { email, code });
  }
  await sendBrandedEmail({
    to: email,
    subject: 'Your verification code — Oriental Digital Services',
    heading: 'Confirm your email address',
    bodyParagraphs: [
      `Hello ${name}, use this code to finish creating your account:`,
      code,
      'The code expires in 10 minutes. If you did not request it, you can safely ignore this email.',
    ],
  });
}

/** In production, refuse sign-up rather than silently failing to send the code. */
function signupDeliveryReady(res: Response): boolean {
  if (!isEmailDeliveryEnabled() && process.env.NODE_ENV === 'production') {
    res.status(503).json({ error: 'Email verification is not configured yet. Please try again later.' });
    return false;
  }
  return true;
}

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Security headers tuned for Vite/AI Studio iframe compatibility
  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
      frameguard: false,
    })
  );
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(self), microphone=(), geolocation=()');
    next();
  });
  app.use(compression());

  // PWA assets. Served explicitly so sw.js is never cached by intermediaries
  // and always revalidated; the worker itself never touches /api/*.
  const pwaFile = (name: string) => {
    const candidates = [
      path.resolve(process.cwd(), 'dist', name),
      path.resolve(process.cwd(), 'public', name),
    ];
    return candidates.find((c) => fs.existsSync(c)) ?? null;
  };
  app.get('/sw.js', (_req, res) => {
    const file = pwaFile('sw.js');
    if (!file) return res.status(404).end();
    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Service-Worker-Allowed', '/');
    res.sendFile(file);
  });
  app.get('/manifest.webmanifest', (_req, res) => {
    const file = pwaFile('manifest.webmanifest');
    if (!file) return res.status(404).end();
    res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.sendFile(file);
  });

  // Paystack webhook needs raw body for HMAC verification
  app.post('/api/payments/webhook', express.raw({ type: 'application/json' }), (req, res) => {
    const raw = Buffer.isBuffer(req.body) ? req.body : Buffer.from('');
    const sig = req.header('x-paystack-signature');
    if (!verifyPaystackSignature(raw, sig)) {
      res.status(401).json({ error: 'Invalid webhook signature.' });
      return;
    }
    try {
      const event = JSON.parse(raw.toString('utf8')) as {
        event?: string;
        data?: { reference?: string; amount?: number; currency?: string };
      };
      if (event.event === 'charge.success' && event.data?.reference) {
        const db = loadDb();
        const inv = db.invoices.find((i) => i.reference === event.data!.reference);
        const amountNgn = Math.round((event.data.amount ?? 0) / 100);
        if (
          inv &&
          !(inv.status === 'paid' && inv.cleanDocumentTriggered) &&
          amountNgn >= inv.amountNgn &&
          String(event.data.currency || 'NGN').toUpperCase() === 'NGN'
        ) {
          inv.paymentMethod = 'Paystack Verified Online Payment';
          finalizePaidInvoiceAndGenerateCleanDoc(
            db,
            inv,
            { id: 'system_paystack', name: 'Paystack Webhook', email: 'system@orientalservices.com.ng', role: 'admin' },
            `Webhook verified charge.success (${event.data.reference})`
          );
          saveDb(db);
        }
      }
      res.json({ received: true });
    } catch {
      res.status(400).json({ error: 'Malformed webhook payload.' });
    }
  });

  app.use('/api/ai/photo-plan', express.json({ limit: '7mb' }));
  app.use('/api/owner/import', express.json({ limit: '60mb' }));
  app.use(express.json({ limit: '400kb' }));

  // Lightweight request timing log for API calls
  app.use('/api', (req, res, next) => {
    const start = Date.now();
    res.on('finish', () => {
      if (req.path === '/health') return;
      if (res.statusCode >= 400) {
        logger.warn('API non-OK response', {
          method: req.method,
          path: req.path,
          status: res.statusCode,
          ms: Date.now() - start,
        });
      }
    });
    next();
  });

  // ==========================================
  // SITE MEDIA LIBRARY (backend-managed images)
  // Public read of uploaded files; admin writes need site:manage.
  // ==========================================
  app.get('/media/:file', (req, res) => {
    if (!isMediaFileName(req.params.file)) {
      res.status(404).end();
      return;
    }
    const file = mediaFilePath(req.params.file);
    if (!fs.existsSync(file)) {
      res.status(404).end();
      return;
    }
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.sendFile(file);
  });

  app.get('/api/admin/media', requireAuth, requirePermission('site:manage'), (_req, res) => {
    res.json({ items: listMediaAdmin() });
  });

  app.post(
    '/api/admin/media',
    requireAuth,
    requirePermission('site:manage'),
    upload.single('file'),
    (req: AuthedRequest, res) => {
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'No image supplied.' });
        return;
      }
      const mime = detectSafeMime(file.buffer, file.originalname);
      if (!isAllowedImageMime(mime)) {
        res.status(400).json({ error: 'Upload a JPEG, PNG, or WebP image.' });
        return;
      }
      const requestedKey = cleanString(req.body?.key, 40);
      if (requestedKey && !isKnownMediaKey(requestedKey)) {
        res.status(400).json({ error: 'Unknown media key.' });
        return;
      }
      const { key, entry } = saveMediaUpload({
        buffer: file.buffer,
        mime,
        key: requestedKey || undefined,
        alt: cleanString(req.body?.alt, 200),
      });
      const db = loadDb();
      addAuditLog(db, req.user!, 'UPLOAD_MEDIA', key);
      saveDb(db);
      res.status(201).json({ key, entry });
    }
  );

  app.patch('/api/admin/media/:key', requireAuth, requirePermission('site:manage'), (req: AuthedRequest, res) => {
    const key = req.params.key;
    if (!isKnownMediaKey(key)) {
      res.status(404).json({ error: 'Unknown media key.' });
      return;
    }
    const entry = setMediaAlt(key, cleanString(req.body?.alt, 200));
    if (!entry) {
      res.status(404).json({ error: 'No uploaded image for this key. Upload one first.' });
      return;
    }
    const db = loadDb();
    addAuditLog(db, req.user!, 'UPDATE_MEDIA_ALT', key);
    saveDb(db);
    res.json({ key, entry });
  });

  app.delete('/api/admin/media/:key', requireAuth, requirePermission('site:manage'), (req: AuthedRequest, res) => {
    const key = req.params.key;
    if (!isKnownMediaKey(key)) {
      res.status(404).json({ error: 'Unknown media key.' });
      return;
    }
    if (!removeMedia(key)) {
      res.status(404).json({ error: 'Nothing to remove; the bundled image is already in use.' });
      return;
    }
    const db = loadDb();
    addAuditLog(db, req.user!, 'REMOVE_MEDIA', key);
    saveDb(db);
    res.json({ key, reverted: isBuiltinMediaKey(key) });
  });

  // Health
  app.get('/api/health', (_req, res) => {
    const db = loadDb();
    res.json({
      status: 'online',
      service: `${db.siteConfig.companyName} API`,
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
    });
  });

  // Preserved Oriental Digital Services utility routes
  app.use('/api/mail', mailLimiter, (req, res) => void handleMailProxy(req, res));
  app.use('/mail', mailLimiter, (req, res) => void handleMailProxy(req, res));
  app.get('/api/numbers', mailLimiter, handleNumbers);
  app.get('/numbers', mailLimiter, handleNumbers);
  app.get('/api/sms', mailLimiter, (req, res) => void handleSms(req, res));
  app.get('/sms', mailLimiter, (req, res) => void handleSms(req, res));

  // ==========================================
  // PUBLIC BOOTSTRAP & CONTACT
  // ==========================================
  app.get('/api/public/bootstrap', (_req, res) => {
    const db = loadDb();
    const publishedServices = db.services.filter((s) => s.published && s.status === 'active');
    const activeTemplates = db.documentTemplates.filter((t) => t.active);
    const activePaymentMethods = [...(db.siteConfig.paymentMethods || [])]
      .filter((m) => m.active)
      .sort((a, b) => a.order - b.order)
      .map(sanitizePaymentMethodForPublic);
    const adminExists = db.users.some((u) => u.role === 'admin' && u.active);
    const { aiSystemInstructions: _hiddenInstructions, ...publicSiteConfig } = db.siteConfig;
    res.json({
      mediaLibrary: publicMediaLibrary(),
      siteConfig: {
        ...publicSiteConfig,
        aiSystemInstructions: '',
        watermarkConfig: normalizeWatermarkConfig(db.siteConfig.watermarkConfig),
        paymentMethods: activePaymentMethods,
      },
      services: publishedServices,
      portfolioItems: [...(db.portfolioItems || [])]
        .filter((p) => p.visible)
        .sort((a, b) => a.order - b.order),
      documentTemplates: activeTemplates,
      faqs: db.faqs,
      testimonials: db.testimonials.filter((t) => t.verified),
      adminClaimed: adminExists,
      adminSetupCodeRequired: Boolean(process.env.ADMIN_SETUP_CODE?.trim()),
      features: {
        onlinePaymentsEnabled: Boolean(getActivePaymentProvider()),
        liveFlightsEnabled: isLiveFlightApiConfigured(),
        emailDeliveryEnabled: isEmailDeliveryEnabled(),
        cloudStorageEnabled: isCloudStorageConfigured(),
        liveSmsEnabled: Boolean(process.env.SMS_PROVIDER_URL?.trim()),
      },
    });
  });

  app.post('/api/public/contact', contactLimiter, (req, res) => {
    const parsed = contactInquirySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid inquiry.' });
      return;
    }
    const db = loadDb();
    const inquiry = {
      id: generateId('inq'),
      ...parsed.data,
      status: 'new' as const,
      createdAt: new Date().toISOString(),
    };
    db.inquiries.unshift(inquiry);
    notifyStaffAndAdmins(db, 'New Contact Inquiry', `${inquiry.name}: ${inquiry.subject}`);
    saveDb(db);
    res.status(201).json({ ok: true, id: inquiry.id });
  });

  // Optional live flight search (honest assisted fallback when unconfigured)
  app.post('/api/travel/search-offers', aiLimiter, async (req, res) => {
    const parsed = flightSearchSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid flight search.' });
      return;
    }
    const result = await searchFlightOffers(parsed.data);
    res.json(result);
  });

  // ==========================================
  // AUTH, SESSIONS, TOTP MFA & RECOVERY
  // ==========================================
  // ==========================================
  // SIGN-UP: puzzle -> email code -> account
  // No account exists until the code is confirmed.
  // ==========================================
  app.get('/api/auth/puzzle', puzzleLimiter, (_req, res) => {
    res.json(createPuzzle());
  });

  app.post('/api/auth/register', authLimiter, (_req, res) => {
    res.status(410).json({
      error: 'Accounts are now created with a quick puzzle and an email code. Start at /api/auth/puzzle.',
    });
  });

  app.post('/api/auth/signup/start', authLimiter, (req, res) => {
    const parsed = signupStartSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid sign-up details.' });
      return;
    }
    const { name, phone, password, challengeId, selected } = parsed.data;
    const email = parsed.data.email.toLowerCase();
    if (!verifyPuzzle(challengeId, selected)) {
      res.status(400).json({ error: 'That selection did not match. Please try the new puzzle.' });
      return;
    }
    if (!signupDeliveryReady(res)) return;

    const db = loadDb();
    prunePendingSignups(db);
    const pendingId = generateId('sgn');
    const timing = { expiresInSeconds: OTP_TTL_MS / 1000, resendInSeconds: RESEND_COOLDOWN_MS / 1000 };
    const existing = db.pendingSignups.find((p) => p.email === email);
    if (existing && Date.now() - existing.lastSentAt < RESEND_COOLDOWN_MS) {
      saveDb(db);
      res.status(429).json({ error: 'A code was just sent. Please wait a moment before requesting another.' });
      return;
    }
    if (db.users.some((u) => u.email === email)) {
      // Same response shape as a new address, so existing accounts are not revealed.
      saveDb(db);
      res.status(202).json({ pendingId, ...timing });
      return;
    }

    const code = generateOtp();
    const { salt, hash } = hashPassword(password);
    db.pendingSignups = db.pendingSignups.filter((p) => p.email !== email);
    db.pendingSignups.push({
      id: pendingId,
      email,
      name,
      phone,
      passwordSalt: salt,
      passwordHash: hash,
      otpHash: hashOtp(code, pendingId),
      otpExpiresAt: Date.now() + OTP_TTL_MS,
      lastSentAt: Date.now(),
      attempts: 0,
      createdAt: new Date().toISOString(),
    });
    saveDb(db);
    void sendSignupCode(email, name, code);
    res.status(202).json({ pendingId, ...timing });
  });

  app.post('/api/auth/signup/resend', authLimiter, (req, res) => {
    const parsed = signupResendSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid request.' });
      return;
    }
    const { pendingId, challengeId, selected } = parsed.data;
    if (!verifyPuzzle(challengeId, selected)) {
      res.status(400).json({ error: 'That selection did not match. Please try the new puzzle.' });
      return;
    }
    if (!signupDeliveryReady(res)) return;
    const db = loadDb();
    prunePendingSignups(db);
    const pending = db.pendingSignups.find((p) => p.id === pendingId);
    if (!pending) {
      saveDb(db);
      res.status(400).json({ error: 'This sign-up has expired. Please start again.' });
      return;
    }
    if (Date.now() - pending.lastSentAt < RESEND_COOLDOWN_MS) {
      saveDb(db);
      res.status(429).json({ error: 'Please wait a moment before requesting another code.' });
      return;
    }
    const code = generateOtp();
    pending.otpHash = hashOtp(code, pending.id);
    pending.otpExpiresAt = Date.now() + OTP_TTL_MS;
    pending.lastSentAt = Date.now();
    pending.attempts = 0;
    saveDb(db);
    void sendSignupCode(pending.email, pending.name, code);
    res.status(202).json({
      pendingId: pending.id,
      expiresInSeconds: OTP_TTL_MS / 1000,
      resendInSeconds: RESEND_COOLDOWN_MS / 1000,
    });
  });

  app.post('/api/auth/signup/verify', authLimiter, (req, res) => {
    const parsed = signupVerifySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Enter the 6-digit code.' });
      return;
    }
    const { pendingId, code } = parsed.data;
    const db = loadDb();
    prunePendingSignups(db);
    const pending = db.pendingSignups.find((p) => p.id === pendingId);
    if (!pending) {
      saveDb(db);
      res.status(400).json({ error: 'This code is invalid or has expired. Please request a new one.' });
      return;
    }
    if (pending.attempts >= OTP_MAX_ATTEMPTS) {
      db.pendingSignups = db.pendingSignups.filter((p) => p.id !== pending.id);
      saveDb(db);
      res.status(429).json({ error: 'Too many incorrect attempts. Please start sign-up again.' });
      return;
    }
    if (!verifyOtpHash(code, pending.id, pending.otpHash)) {
      pending.attempts += 1;
      saveDb(db);
      const left = OTP_MAX_ATTEMPTS - pending.attempts;
      res.status(400).json({
        error:
          left > 0
            ? `Incorrect code. ${left} attempt${left === 1 ? '' : 's'} left.`
            : 'Too many incorrect attempts. Please start sign-up again.',
      });
      return;
    }
    if (db.users.some((u) => u.email === pending.email)) {
      db.pendingSignups = db.pendingSignups.filter((p) => p.id !== pending.id);
      saveDb(db);
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const user: StoredUser = {
      id: generateId('usr'),
      name: pending.name,
      email: pending.email,
      phone: pending.phone,
      role: 'customer',
      passwordSalt: pending.passwordSalt,
      passwordHash: pending.passwordHash,
      emailVerified: true,
      mfaEnabled: false,
      active: true,
      createdAt: new Date().toISOString(),
    };
    db.users.push(user);
    db.pendingSignups = db.pendingSignups.filter((p) => p.id !== pending.id);
    addNotification(
      db,
      user.id,
      'Welcome to Oriental Digital Services',
      'Your customer workspace is ready. Request graphic design, photo editing, document drafts, or assisted flight quotes anytime.'
    );
    saveDb(db);

    const token = createPersistedSession(user.id, req);
    setSessionCookie(res, token);
    void sendBrandedEmail({
      to: user.email,
      subject: 'Welcome to Oriental Digital Services',
      heading: `Welcome, ${user.name}`,
      bodyParagraphs: [
        'Your Oriental Digital Services account is ready.',
        'Submit design briefs, photo editing orders, document drafts, and assisted flight requests directly from your dashboard.',
      ],
      actionUrl: process.env.APP_URL ? `${process.env.APP_URL}/dashboard` : undefined,
      actionLabel: 'Open Dashboard',
    });
    res.status(201).json({ token, user: sanitizeUser(user) });
  });

  app.post('/api/auth/claim-admin', authLimiter, (req, res) => {
    const db = loadDb();
    if (db.users.some((u) => u.role === 'admin' && u.active)) {
      res.status(403).json({ error: 'Super Admin account has already been set up.' });
      return;
    }
    const parsed = claimAdminSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid admin setup data.' });
      return;
    }
    const expectedCode = process.env.ADMIN_SETUP_CODE?.trim();
    if (expectedCode) {
      const a = Buffer.from(parsed.data.setupCode || '');
      const b = Buffer.from(expectedCode);
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        res.status(403).json({ error: 'Invalid admin setup code.' });
        return;
      }
    }

    const email = parsed.data.email.toLowerCase();
    if (db.users.some((u) => u.email === email)) {
      res.status(409).json({ error: 'That email is already registered.' });
      return;
    }

    const { salt, hash } = hashPassword(parsed.data.password);
    const admin: StoredUser = {
      id: generateId('adm'),
      name: parsed.data.name,
      email,
      phone: parsed.data.phone || '+234 706 812 8334',
      role: 'admin',
      passwordSalt: salt,
      passwordHash: hash,
      emailVerified: true,
      mfaEnabled: false,
      active: true,
      createdAt: new Date().toISOString(),
    };
    admin.ownerAccount = true;
    db.users.push(admin);
    addAuditLog(db, admin, 'CLAIM_SUPER_ADMIN', admin.email);
    saveDb(db);

    const token = createPersistedSession(admin.id, req);
    setSessionCookie(res, token);
    res.status(201).json({ token, user: sanitizeUser(admin) });
  });

  app.post('/api/auth/login', authLimiter, (req, res) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid login input.' });
      return;
    }
    const email = parsed.data.email.toLowerCase();
    if (isLoginLocked(email)) {
      res.status(429).json({ error: 'Account temporarily locked after repeated failures. Try again in 15 minutes.' });
      return;
    }

    const db = loadDb();
    const user = db.users.find((u) => u.email === email);
    if (!user || !user.active || !verifyPassword(parsed.data.password, user.passwordSalt, user.passwordHash)) {
      recordLoginFailure(email);
      addAuditLog(db, { id: 'anonymous', name: email, role: 'customer' }, 'LOGIN_FAILED', email);
      saveDb(db);
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    clearLoginFailures(email);

    // Enforce TOTP MFA challenge if enabled
    if (user.mfaEnabled && user.totpSecret) {
      const challengeToken = crypto.randomBytes(24).toString('hex');
      db.authTokens.unshift({
        id: generateId('tok'),
        tokenHash: hashToken(challengeToken),
        userId: user.id,
        purpose: 'mfa_challenge',
        expiresAt: Date.now() + 1000 * 60 * 5,
        used: false,
        createdAt: new Date().toISOString(),
      });
      saveDb(db);
      res.json({ mfaRequired: true, challengeToken });
      return;
    }

    const token = createPersistedSession(user.id, req);
    setSessionCookie(res, token);
    res.json({ token, user: sanitizeUser(user) });
  });

  app.post('/api/auth/mfa/challenge', authLimiter, (req, res) => {
    const parsed = mfaChallengeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Enter your 6-digit authenticator or recovery code.' });
      return;
    }
    const db = loadDb();
    const challenge = db.authTokens.find(
      (t) =>
        t.purpose === 'mfa_challenge' &&
        !t.used &&
        t.expiresAt > Date.now() &&
        t.tokenHash === hashToken(parsed.data.challengeToken)
    );
    if (!challenge) {
      res.status(401).json({ error: 'MFA challenge expired. Please sign in again.' });
      return;
    }
    const user = db.users.find((u) => u.id === challenge.userId && u.active);
    if (!user || !user.totpSecret) {
      res.status(401).json({ error: 'Account unavailable.' });
      return;
    }

    const code = parsed.data.code.trim().toUpperCase();
    const validTotp = verifyTotpCode(user.totpSecret, code);
    let usedBackup = false;
    if (!validTotp && Array.isArray(user.totpBackupHashes)) {
      const codeHash = hashToken(code);
      const idx = user.totpBackupHashes.indexOf(codeHash);
      if (idx !== -1) {
        user.totpBackupHashes.splice(idx, 1);
        usedBackup = true;
      }
    }
    if (!validTotp && !usedBackup) {
      res.status(401).json({ error: 'Invalid verification code.' });
      return;
    }

    challenge.used = true;
    saveDb(db);
    const token = createPersistedSession(user.id, req);
    setSessionCookie(res, token);
    res.json({ token, user: sanitizeUser(user) });
  });

  app.post('/api/auth/mfa/setup', requireAuth, (req: AuthedRequest, res) => {
    const db = loadDb();
    const user = db.users.find((u) => u.id === req.user!.id);
    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    const secret = generateTotpSecret();
    user.pendingMfaSecret = secret;
    saveDb(db);
    res.json({
      secret,
      otpAuthUri: buildOtpAuthUri({
        issuer: db.siteConfig.companyName,
        account: user.email,
        secret,
      }),
    });
  });

  app.post('/api/auth/mfa/verify-enable', requireAuth, (req: AuthedRequest, res) => {
    const parsed = mfaVerifySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Enter the 6-digit code from your authenticator app.' });
      return;
    }
    const db = loadDb();
    const user = db.users.find((u) => u.id === req.user!.id);
    if (!user || !user.pendingMfaSecret) {
      res.status(400).json({ error: 'Start MFA setup first.' });
      return;
    }
    if (!verifyTotpCode(user.pendingMfaSecret, parsed.data.code)) {
      res.status(400).json({ error: 'That code did not match. Check your device clock and try again.' });
      return;
    }
    const backup = generateBackupCodes(8);
    user.totpSecret = user.pendingMfaSecret;
    user.pendingMfaSecret = undefined;
    user.totpBackupHashes = backup.hashes;
    user.mfaEnabled = true;
    addAuditLog(db, user, 'MFA_ENABLED', user.email);
    saveDb(db);
    res.json({ user: sanitizeUser(user), backupCodes: backup.plain });
  });

  app.post('/api/auth/mfa/disable', requireAuth, (req: AuthedRequest, res) => {
    const parsed = mfaDisableSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Password and authenticator code are required.' });
      return;
    }
    const db = loadDb();
    const user = db.users.find((u) => u.id === req.user!.id);
    if (!user || !verifyPassword(parsed.data.password, user.passwordSalt, user.passwordHash)) {
      res.status(400).json({ error: 'Incorrect password.' });
      return;
    }
    if (!user.totpSecret || !verifyTotpCode(user.totpSecret, parsed.data.code)) {
      res.status(400).json({ error: 'Invalid authenticator code.' });
      return;
    }
    user.mfaEnabled = false;
    user.totpSecret = undefined;
    user.totpBackupHashes = undefined;
    addAuditLog(db, user, 'MFA_DISABLED', user.email);
    saveDb(db);
    res.json({ user: sanitizeUser(user) });
  });

  app.post('/api/auth/forgot-password', authLimiter, (req, res) => {
    const parsed = forgotPasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Enter a valid email address.' });
      return;
    }
    const db = loadDb();
    const user = db.users.find((u) => u.email === parsed.data.email.toLowerCase() && u.active);
    if (user) {
      const rawToken = crypto.randomBytes(24).toString('hex');
      db.authTokens.unshift({
        id: generateId('tok'),
        tokenHash: hashToken(rawToken),
        userId: user.id,
        purpose: 'password_reset',
        expiresAt: Date.now() + 1000 * 60 * 60,
        used: false,
        createdAt: new Date().toISOString(),
      });
      saveDb(db);
      const resetUrl = process.env.APP_URL
        ? `${process.env.APP_URL}/auth?reset=${encodeURIComponent(rawToken)}`
        : undefined;
      void sendBrandedEmail({
        to: user.email,
        subject: 'Password Reset Request — Oriental Digital Services',
        heading: 'Reset your password',
        bodyParagraphs: [
          'A password reset was requested for your account. This link expires in 1 hour.',
          resetUrl ? `Use the link below or paste reset token: ${rawToken}` : `Your reset token is: ${rawToken}`,
        ],
        actionUrl: resetUrl,
        actionLabel: 'Reset Password',
      });
    }
    res.json({
      ok: true,
      emailDeliveryEnabled: isEmailDeliveryEnabled(),
      message: isEmailDeliveryEnabled()
        ? 'If an account matches that email, a password reset link has been sent.'
        : 'Password reset token created. Connect RESEND_API_KEY in server secrets for automated email delivery, or contact WhatsApp support.',
    });
  });

  app.post('/api/auth/reset-password', authLimiter, (req, res) => {
    const parsed = resetPasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid reset request.' });
      return;
    }
    const db = loadDb();
    const record = db.authTokens.find(
      (t) =>
        t.purpose === 'password_reset' &&
        !t.used &&
        t.expiresAt > Date.now() &&
        t.tokenHash === hashToken(parsed.data.token)
    );
    if (!record) {
      res.status(400).json({ error: 'Reset token is invalid or expired.' });
      return;
    }
    const user = db.users.find((u) => u.id === record.userId && u.active);
    if (!user) {
      res.status(400).json({ error: 'Account unavailable.' });
      return;
    }
    const { salt, hash } = hashPassword(parsed.data.newPassword);
    user.passwordSalt = salt;
    user.passwordHash = hash;
    record.used = true;
    revokeUserSessions(db, user.id);
    addAuditLog(db, user, 'PASSWORD_RESET', user.email);
    saveDb(db);
    res.json({ ok: true });
  });

  app.post('/api/auth/verify-email/request', requireAuth, (req: AuthedRequest, res) => {
    const db = loadDb();
    const rawToken = crypto.randomBytes(24).toString('hex');
    db.authTokens.unshift({
      id: generateId('tok'),
      tokenHash: hashToken(rawToken),
      userId: req.user!.id,
      purpose: 'email_verify',
      expiresAt: Date.now() + 1000 * 60 * 60 * 24,
      used: false,
      createdAt: new Date().toISOString(),
    });
    saveDb(db);
    void sendBrandedEmail({
      to: req.user!.email,
      subject: 'Verify your email — Oriental Digital Services',
      heading: 'Confirm your email address',
      bodyParagraphs: [`Use verification code ${rawToken} to confirm your email.`],
    });
    res.json({
      ok: true,
      message: isEmailDeliveryEnabled()
        ? 'Verification email sent.'
        : 'Email provider not yet configured (RESEND_API_KEY pending).',
    });
  });

  app.post('/api/auth/verify-email/confirm', requireAuth, (req: AuthedRequest, res) => {
    const parsed = verifyEmailConfirmSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid verification token.' });
      return;
    }
    const db = loadDb();
    const tok = db.authTokens.find(
      (t) =>
        t.purpose === 'email_verify' &&
        t.userId === req.user!.id &&
        !t.used &&
        t.expiresAt > Date.now() &&
        t.tokenHash === hashToken(parsed.data.token)
    );
    if (!tok) {
      res.status(400).json({ error: 'Verification token is invalid or expired.' });
      return;
    }
    const user = db.users.find((u) => u.id === req.user!.id);
    if (user) user.emailVerified = true;
    tok.used = true;
    saveDb(db);
    res.json({ user: user ? sanitizeUser(user) : null });
  });

  app.post('/api/auth/logout', (req, res) => {
    const resolved = resolveSession(req);
    if (resolved) {
      const db = loadDb();
      db.sessions = db.sessions.filter((s) => s.id !== resolved.session.id);
      saveDb(db);
    }
    clearSessionCookie(res);
    res.json({ ok: true });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
    res.json({ user: sanitizeUser(req.user!) });
  });

  app.get('/api/auth/sessions', requireAuth, (req: AuthedRequest, res) => {
    const db = loadDb();
    const list = db.sessions
      .filter((s) => s.userId === req.user!.id && s.expiresAt > Date.now())
      .map((s) => ({
        id: s.id,
        userAgent: s.userAgent,
        createdAt: s.createdAt,
        lastSeenAt: s.lastSeenAt,
        expiresAt: new Date(s.expiresAt).toISOString(),
        current: s.id === req.sessionRecord?.id,
      }));
    res.json({ sessions: list });
  });

  app.delete('/api/auth/sessions/:id', requireAuth, (req: AuthedRequest, res) => {
    const db = loadDb();
    const before = db.sessions.length;
    db.sessions = db.sessions.filter((s) => !(s.id === req.params.id && s.userId === req.user!.id));
    if (db.sessions.length === before) {
      res.status(404).json({ error: 'Session not found.' });
      return;
    }
    saveDb(db);
    res.json({ ok: true });
  });

  app.patch('/api/auth/profile', requireAuth, (req: AuthedRequest, res) => {
    const db = loadDb();
    const user = db.users.find((u) => u.id === req.user!.id);
    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    const name = cleanString(req.body?.name, 100);
    const phone = cleanString(req.body?.phone, 32);
    if (name.length >= 2) user.name = name;
    user.phone = phone;
    saveDb(db);
    res.json({ user: sanitizeUser(user) });
  });

  app.post('/api/auth/password', requireAuth, (req: AuthedRequest, res) => {
    const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    if (newPassword.length < 8) {
      res.status(400).json({ error: 'New password must be at least 8 characters long.' });
      return;
    }
    const db = loadDb();
    const user = db.users.find((u) => u.id === req.user!.id);
    if (!user || !verifyPassword(currentPassword, user.passwordSalt, user.passwordHash)) {
      res.status(400).json({ error: 'Current password is incorrect.' });
      return;
    }
    const { salt, hash } = hashPassword(newPassword);
    user.passwordSalt = salt;
    user.passwordHash = hash;
    saveDb(db);
    res.json({ ok: true });
  });

  app.get('/api/auth/export-data', requireAuth, (req: AuthedRequest, res) => {
    const db = loadDb();
    const userId = req.user!.id;
    const payload = {
      exportedAt: new Date().toISOString(),
      profile: sanitizeUser(req.user!),
      orders: db.orders.filter((o) => o.userId === userId).map(stripInternalFieldsForCustomer),
      documents: db.documents.filter((d) => d.userId === userId),
      invoices: db.invoices.filter((i) => i.userId === userId),
      notifications: db.notifications.filter((n) => n.userId === userId),
    };
    res.setHeader('Content-Disposition', 'attachment; filename="oriental-my-data.json"');
    res.json(payload);
  });

  app.post('/api/auth/delete-account', requireAuth, (req: AuthedRequest, res) => {
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const db = loadDb();
    const user = db.users.find((u) => u.id === req.user!.id);
    if (!user || !verifyPassword(password, user.passwordSalt, user.passwordHash)) {
      res.status(400).json({ error: 'Password confirmation failed.' });
      return;
    }
    if (user.role === 'admin' && db.users.filter((u) => u.role === 'admin' && u.active).length <= 1) {
      res.status(400).json({ error: 'Cannot delete the sole active Super Admin account.' });
      return;
    }
    user.active = false;
    user.name = 'Deleted User';
    user.email = `deleted+${user.id}@anonymized.local`;
    user.phone = '';
    user.totpSecret = undefined;
    user.totpBackupHashes = undefined;
    user.mfaEnabled = false;
    revokeUserSessions(db, user.id);
    addAuditLog(db, user, 'DELETE_ACCOUNT_SELF', user.id);
    saveDb(db);
    clearSessionCookie(res);
    res.json({ ok: true });
  });

  // ==========================================
  // REAL FILE UPLOAD & PRIVATE DOWNLOAD
  // ==========================================
  app.post('/api/files/upload', requireAuth, uploadLimiter, upload.single('file'), (req: AuthedRequest, res) => {
    const file = req.file;
    if (!file) {
      res.status(400).json({ error: 'No file supplied.' });
      return;
    }
    const safeMime = detectSafeMime(file.buffer, file.originalname);
    if (!safeMime) {
      res.status(400).json({
        error: 'Unsupported or unsafe file type. Allowed: JPEG, PNG, WebP, PDF, DOCX, XLSX, ZIP, or plain TXT.',
      });
      return;
    }

    const kindRaw = cleanString(req.body?.kind, 30);
    const isTeam = req.user!.role === 'staff' || req.user!.role === 'admin';
    const kind =
      kindRaw === 'deliverable' && isTeam
        ? 'deliverable'
        : kindRaw === 'payment_proof'
          ? 'payment_proof'
          : 'customer_upload';

    const storageKey = saveLocalFile(file.buffer);
    const record = {
      id: generateId('fil'),
      ownerId: req.user!.id,
      orderId: cleanString(req.body?.orderId, 80) || undefined,
      kind: kind as 'customer_upload' | 'deliverable' | 'payment_proof',
      originalName: sanitizeOriginalName(file.originalname),
      storageKey,
      mimeType: safeMime,
      sizeBytes: file.size,
      createdAt: new Date().toISOString(),
    };
    const db = loadDb();
    db.files.unshift(record);
    saveDb(db);

    res.status(201).json({
      file: {
        id: record.id,
        name: record.originalName,
        mimeType: record.mimeType,
        sizeBytes: record.sizeBytes,
        kind: record.kind,
        uploadedAt: record.createdAt,
      },
    });
  });

  app.get('/api/files/:id', requireAuth, (req: AuthedRequest, res) => {
    const db = loadDb();
    const record = db.files.find((f) => f.id === req.params.id);
    if (!record) {
      res.status(404).json({ error: 'File not found.' });
      return;
    }
    const isTeam = req.user!.role === 'staff' || req.user!.role === 'admin';
    const linkedOrder = record.orderId ? db.orders.find((o) => o.id === record.orderId) : undefined;
    const isOrderOwner = linkedOrder && linkedOrder.userId === req.user!.id;
    const isAttachmentOnOwnOrder = db.orders.some(
      (o) => o.userId === req.user!.id && o.attachments.some((a) => a.fileId === record.id)
    );
    if (!isTeam && record.ownerId !== req.user!.id && !isOrderOwner && !isAttachmentOnOwnOrder) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }
    // Hard gate: never serve clean unwatermarked document bytes before payment confirmation
    if (record.kind === 'document_clean') {
      const linkedDoc = db.documents.find((d) => d.cleanPdfFileId === record.id);
      if (!linkedDoc) {
        res.status(403).json({ error: 'Clean document record unavailable.' });
        return;
      }
      if (!isTeam && linkedDoc.userId !== req.user!.id) {
        res.status(403).json({ error: 'Access denied.' });
        return;
      }
      if (linkedDoc.paymentStatus !== 'confirmed') {
        res.status(403).json({ error: 'Payment confirmation is required before downloading the clean document.' });
        return;
      }
    }
    const bytes = readLocalFile(record.storageKey);
    if (!bytes) {
      res.status(404).json({ error: 'Stored file bytes unavailable.' });
      return;
    }
    res.setHeader('Content-Type', record.mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${sanitizeOriginalName(record.originalName)}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(bytes);
  });

  app.delete('/api/files/:id', requireAuth, (req: AuthedRequest, res) => {
    const db = loadDb();
    const idx = db.files.findIndex((f) => f.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'File not found.' });
      return;
    }
    const rec = db.files[idx];
    if (req.user!.role !== 'admin' && rec.ownerId !== req.user!.id) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }
    deleteLocalFile(rec.storageKey);
    db.files.splice(idx, 1);
    saveDb(db);
    res.json({ ok: true });
  });

  // ==========================================
  // GEMINI AI ENDPOINTS
  // ==========================================
  app.post('/api/ai/chat', aiLimiter, async (req, res) => {
    const message = cleanString(req.body?.message, 2000);
    if (!message) {
      res.status(400).json({ error: 'Please enter a message.' });
      return;
    }
    const db = loadDb();
    if (!db.siteConfig.aiAssistantEnabled) {
      res.status(503).json({
        error: 'The AI assistant is currently paused by the administrator. Please contact WhatsApp support.',
      });
      return;
    }
    const resolved = resolveSession(req);
    const userOrders = resolved ? db.orders.filter((o) => o.userId === resolved.user.id) : undefined;
    const historyRaw = Array.isArray(req.body?.history) ? req.body.history : [];
    const history: ChatHistoryTurn[] = historyRaw
      .slice(-8)
      .filter((t: unknown) => t && typeof t === 'object')
      .map((t: { role?: string; text?: string }) => ({
        role: t.role === 'assistant' ? 'assistant' : 'user',
        text: cleanString(t.text, 1000),
      }))
      .filter((t: ChatHistoryTurn) => Boolean(t.text));

    const start = Date.now();
    try {
      const reply = await runAssistantChat({
        siteConfig: db.siteConfig,
        publishedServices: db.services.filter((s) => s.published && s.status === 'active'),
        knowledgeBase: db.knowledgeBase,
        userOrders,
        message,
        currentPage: cleanString(req.body?.currentPage, 80),
        history,
      });
      db.aiLogs.unshift({
        id: generateId('ai'),
        feature: 'chat',
        userId: resolved?.user.id,
        ok: true,
        latencyMs: Date.now() - start,
        createdAt: new Date().toISOString(),
      });
      db.aiLogs = db.aiLogs.slice(0, 250);
      const chatMode = db.siteConfig.aiFeatureModes?.chat ?? 'auto';
      db.aiRequests.unshift({
        id: generateId('air'),
        feature: 'chat',
        title: `AI Chat: ${message.slice(0, 60)}`,
        inputSummary: message.slice(0, 280),
        inputData: message,
        aiOutput: reply,
        status: chatMode === 'manual_approval' ? 'needs_manual_review' : 'auto_completed',
        userId: resolved?.user.id,
        userName: resolved?.user.name,
        userEmail: resolved?.user.email,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
      db.aiRequests = db.aiRequests.slice(0, 250);
      saveDb(db);
      res.json({ reply });
    } catch (err) {
      const msg = err instanceof AiServiceError ? err.message : 'The AI assistant is temporarily unavailable. Please try again shortly.';
      db.aiLogs.unshift({
        id: generateId('ai'),
        feature: 'chat',
        userId: resolved?.user.id,
        ok: false,
        latencyMs: Date.now() - start,
        error: msg.slice(0, 200),
        createdAt: new Date().toISOString(),
      });
      db.aiLogs = db.aiLogs.slice(0, 250);
      saveDb(db);
      res.status(msg.includes('timed out') ? 504 : 502).json({ error: msg });
    }
  });

  app.post('/api/ai/brief', aiLimiter, async (req, res) => {
    const serviceTitle = cleanString(req.body?.serviceTitle, 120);
    const fields = cleanRecord(req.body?.fields, 18, 1200);
    const refinementNote = cleanString(req.body?.refinementNote, 600) || undefined;
    if (!serviceTitle) {
      res.status(400).json({ error: 'Select a design service first.' });
      return;
    }
    const db = loadDb();
    const resolved = resolveSession(req);
    const start = Date.now();
    try {
      const brief = await runDesignBrief({ serviceTitle, fields, refinementNote });
      db.aiLogs.unshift({
        id: generateId('ai'),
        feature: 'brief',
        userId: resolved?.user.id,
        ok: true,
        latencyMs: Date.now() - start,
        createdAt: new Date().toISOString(),
      });
      db.aiLogs = db.aiLogs.slice(0, 250);
      const briefMode = db.siteConfig.aiFeatureModes?.brief ?? 'auto';
      db.aiRequests.unshift({
        id: generateId('air'),
        feature: 'brief',
        title: `Design Brief: ${serviceTitle}`,
        inputSummary: Object.entries(fields).map(([k, v]) => `${k}: ${v}`).join(' · ').slice(0, 280) || serviceTitle,
        inputData: JSON.stringify(fields, null, 2).slice(0, 4000),
        aiOutput: JSON.stringify(brief, null, 2).slice(0, 12000),
        status: briefMode === 'manual_approval' ? 'needs_manual_review' : 'auto_completed',
        userId: resolved?.user.id,
        userName: resolved?.user.name,
        userEmail: resolved?.user.email,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
      db.aiRequests = db.aiRequests.slice(0, 250);
      saveDb(db);
      res.json({ brief });
    } catch (err) {
      const msg = err instanceof AiServiceError ? err.message : 'Could not organize the design brief. Please try again.';
      db.aiLogs.unshift({
        id: generateId('ai'),
        feature: 'brief',
        userId: resolved?.user.id,
        ok: false,
        latencyMs: Date.now() - start,
        error: msg.slice(0, 200),
        createdAt: new Date().toISOString(),
      });
      db.aiLogs = db.aiLogs.slice(0, 250);
      saveDb(db);
      res.status(msg.includes('timed out') ? 504 : 502).json({ error: msg });
    }
  });

  app.post('/api/ai/document', aiLimiter, async (req, res) => {
    const templateId = cleanString(req.body?.templateId, 80);
    const fields = cleanRecord(req.body?.fields, 16, 2000);
    const db = loadDb();
    const template = db.documentTemplates.find((t) => t.id === templateId && t.active);
    if (!template) {
      res.status(404).json({ error: 'Document template not found.' });
      return;
    }
    const resolved = resolveSession(req);
    const isAdmin = resolved?.user.role === 'admin';
    if (template.trialEnabled === false && !isAdmin) {
      res.status(403).json({
        error: 'Free trial generation is currently disabled for this document category. Please place a paid order or contact our desk.',
      });
      return;
    }
    const start = Date.now();
    try {
      const draft = await runDocumentDraft({
        templateTitle: template.title,
        classification: template.classification,
        fields,
      });
      const isDraftLegalWatermark =
        template.classification === 'draft_legal' || template.classification === 'draft_property';
      const pricing = getTemplateEffectivePrice(template, false);
      const now = new Date().toISOString();

      db.aiLogs.unshift({
        id: generateId('ai'),
        feature: 'document',
        userId: resolved?.user.id,
        ok: true,
        latencyMs: Date.now() - start,
        createdAt: now,
      });
      db.aiLogs = db.aiLogs.slice(0, 250);
      const docMode = db.siteConfig.aiFeatureModes?.document ?? 'auto';
      db.aiRequests.unshift({
        id: generateId('air'),
        feature: 'document',
        title: `Document Trial: ${template.title}`,
        inputSummary: Object.entries(fields).map(([k, v]) => `${k}: ${v}`).join(' · ').slice(0, 280) || template.title,
        inputData: JSON.stringify(fields, null, 2).slice(0, 4000),
        aiOutput: (typeof draft === 'string' ? draft : JSON.stringify(draft, null, 2)).slice(0, 12000),
        status: docMode === 'manual_approval' ? 'needs_manual_review' : 'auto_completed',
        userId: resolved?.user.id,
        userName: resolved?.user.name,
        userEmail: resolved?.user.email,
        createdAt: now,
        updatedAt: now,
      });
      db.aiRequests = db.aiRequests.slice(0, 250);

      let createdDoc: CustomerDocument | undefined;
      let watermarkedPdfBase64: string | undefined;

      if (resolved?.user) {
        const docId = generateId('doc');
        const trialPdf = generateAndStoreDocumentPdf(db, {
          ownerId: resolved.user.id,
          documentId: docId,
          title: draft.documentTitle || template.title,
          category: template.category,
          body: draft.formattedBody,
          disclaimer: draft.disclaimer,
          isTrialWatermarked: true,
          isDraftLegalWatermark,
        });
        createdDoc = {
          id: docId,
          userId: resolved.user.id,
          templateId: template.id,
          submittedFields: fields,
          title: draft.documentTitle || template.title,
          category: template.category,
          classification: template.classification,
          content: draft.formattedBody,
          disclaimer: draft.disclaimer,
          status: 'draft',
          version: 1,
          priceNgn: pricing.basePriceNgn,
          discountPercent: pricing.discountPercent,
          optionalFeeNgn: Math.max(0, Math.round(Number(template.optionalFeeNgn) || 0)),
          optionalFeeLabel: template.optionalFeeLabel,
          trialEnabled: template.trialEnabled !== false,
          isDraftWatermark: isDraftLegalWatermark,
          trialPdfFileId: trialPdf.fileId,
          paymentStatus: pricing.totalNgn > 0 ? 'unpaid' : 'unpaid',
          finalStatus: 'awaiting_payment',
          createdAt: now,
          updatedAt: now,
        };
        db.documents.unshift(createdDoc);
        addNotification(
          db,
          resolved.user.id,
          'Trial Sample Generated',
          `Your watermarked TRIAL SAMPLE for "${createdDoc.title}" is ready to preview. Submit payment proof to unlock the clean final PDF.`
        );
      } else {
        const buf = renderDocumentPdfBuffer({
          title: draft.documentTitle || template.title,
          category: template.category,
          body: draft.formattedBody,
          disclaimer: draft.disclaimer,
          companyName: db.siteConfig.companyName,
          isTrialWatermarked: true,
          isDraftLegalWatermark,
          watermarkConfig: db.siteConfig.watermarkConfig,
        });
        watermarkedPdfBase64 = buf.toString('base64');
      }

      saveDb(db);
      res.json({
        draft,
        template,
        document: createdDoc,
        watermarkedPdfBase64,
        watermarkConfig: normalizeWatermarkConfig(db.siteConfig.watermarkConfig),
      });
    } catch (err) {
      const msg = err instanceof AiServiceError ? err.message : 'Could not prepare the document draft. Please try again.';
      db.aiLogs.unshift({
        id: generateId('ai'),
        feature: 'document',
        userId: resolved?.user.id,
        ok: false,
        latencyMs: Date.now() - start,
        error: msg.slice(0, 200),
        createdAt: new Date().toISOString(),
      });
      db.aiLogs = db.aiLogs.slice(0, 250);
      saveDb(db);
      res.status(msg.includes('timed out') ? 504 : 502).json({ error: msg });
    }
  });

  app.post('/api/ai/photo-plan', aiLimiter, async (req, res) => {
    const serviceTitle = cleanString(req.body?.serviceTitle, 120);
    const style = cleanString(req.body?.style, 200);
    const dimensions = cleanString(req.body?.dimensions, 120);
    const instructions = cleanString(req.body?.instructions, 1500);
    const consentConfirmed = Boolean(req.body?.consentConfirmed);
    const imageBase64Raw = typeof req.body?.imageBase64 === 'string' ? req.body.imageBase64 : '';
    const imageMimeType = cleanString(req.body?.imageMimeType, 40);

    if (!serviceTitle) {
      res.status(400).json({ error: 'Select a photo editing service first.' });
      return;
    }
    if (serviceTitle.toLowerCase().includes('head swap') && !consentConfirmed) {
      res.status(400).json({
        error: 'Explicit consent confirmation is required for creative head swap requests.',
      });
      return;
    }

    let safeBase64: string | undefined;
    let safeMime: string | undefined;
    if (imageBase64Raw) {
      if (!ALLOWED_PHOTO_MIMES.has(imageMimeType)) {
        res.status(400).json({ error: 'Only JPEG, PNG, or WebP images are accepted.' });
        return;
      }
      const stripped = imageBase64Raw.replace(/^data:image\/[a-zA-Z+]+;base64,/, '');
      if (stripped.length > 6_000_000) {
        res.status(400).json({ error: 'Uploaded image exceeds the 4.5MB analysis limit.' });
        return;
      }
      safeBase64 = stripped;
      safeMime = imageMimeType;
    }

    const db = loadDb();
    const resolved = resolveSession(req);
    const start = Date.now();
    try {
      const plan = await runPhotoEditPlan({
        serviceTitle,
        style,
        dimensions,
        instructions,
        consentConfirmed,
        imageBase64: safeBase64,
        imageMimeType: safeMime,
      });
      db.aiLogs.unshift({
        id: generateId('ai'),
        feature: 'photo',
        userId: resolved?.user.id,
        ok: true,
        latencyMs: Date.now() - start,
        createdAt: new Date().toISOString(),
      });
      db.aiLogs = db.aiLogs.slice(0, 250);
      const photoMode = db.siteConfig.aiFeatureModes?.photo ?? 'manual_approval';
      db.aiRequests.unshift({
        id: generateId('air'),
        feature: 'photo',
        title: `Photo Plan: ${serviceTitle}`,
        inputSummary: `${style || 'Standard'} · ${dimensions || 'Original'} · ${instructions.slice(0, 180)}`,
        inputData: JSON.stringify({ serviceTitle, style, dimensions, instructions, consentConfirmed }, null, 2),
        aiOutput: (typeof plan === 'string' ? plan : JSON.stringify(plan, null, 2)).slice(0, 12000),
        status: photoMode === 'manual_approval' ? 'needs_manual_review' : 'auto_completed',
        userId: resolved?.user.id,
        userName: resolved?.user.name,
        userEmail: resolved?.user.email,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
      db.aiRequests = db.aiRequests.slice(0, 250);
      saveDb(db);
      res.json({ plan });
    } catch (err) {
      const msg = err instanceof AiServiceError ? err.message : 'Could not generate the photo editing plan. Please try again.';
      db.aiLogs.unshift({
        id: generateId('ai'),
        feature: 'photo',
        userId: resolved?.user.id,
        ok: false,
        latencyMs: Date.now() - start,
        error: msg.slice(0, 200),
        createdAt: new Date().toISOString(),
      });
      db.aiLogs = db.aiLogs.slice(0, 250);
      saveDb(db);
      res.status(msg.includes('timed out') ? 504 : 502).json({ error: msg });
    }
  });

  // ==========================================
  // CUSTOMER WORKSPACE ROUTES
  // ==========================================
  app.get('/api/orders', requireAuth, (req: AuthedRequest, res) => {
    const db = loadDb();
    const list = db.orders
      .filter((o) => o.userId === req.user!.id)
      .map(stripInternalFieldsForCustomer);
    res.json({ orders: list });
  });

  app.post('/api/orders', requireAuth, (req: AuthedRequest, res) => {
    const parsed = createOrderSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid order data.' });
      return;
    }
    const db = loadDb();
    const service = db.services.find(
      (s) => s.id === parsed.data.serviceId && s.published && s.status === 'active'
    );
    if (!service) {
      res.status(404).json({ error: 'Selected service is unavailable.' });
      return;
    }
    const details = cleanRecord(parsed.data.details, 24, 2000);
    if (service.id === 'srv_head_swap' && details.consentConfirmed !== 'true') {
      res.status(400).json({ error: 'Explicit consent confirmation is required for head swap requests.' });
      return;
    }

    const orderId = generateId('ord');
    const attachments = parsed.data.attachments.map((a) => {
      const fileRec = a.fileId
        ? db.files.find((f) => f.id === a.fileId && f.ownerId === req.user!.id)
        : undefined;
      if (fileRec) fileRec.orderId = orderId;
      return {
        id: generateId('att'),
        fileId: fileRec?.id,
        kind: 'customer_upload' as const,
        name: sanitizeOriginalName(fileRec?.originalName || a.name),
        mimeType: fileRec?.mimeType || a.mimeType || 'application/octet-stream',
        sizeBytes: fileRec?.sizeBytes ?? (a.sizeBytes || 0),
        uploadedAt: new Date().toISOString(),
      };
    });

    const now = new Date().toISOString();
    const order = {
      id: orderId,
      reference: generateRef('ODS'),
      userId: req.user!.id,
      customerName: req.user!.name,
      customerEmail: req.user!.email,
      serviceId: service.id,
      serviceTitle: service.title,
      category: service.category,
      status: 'submitted' as OrderStatus,
      amountNgn: service.priceNgn, // Always computed server-side
      details,
      aiOutput: parsed.data.aiOutput ? cleanString(parsed.data.aiOutput, 10_000) : undefined,
      attachments,
      messages: [
        {
          id: generateId('msg'),
          senderId: req.user!.id,
          senderName: req.user!.name,
          senderRole: req.user!.role,
          text: `Submitted request for ${service.title}.`,
          createdAt: now,
        },
      ],
      internalNotes: [],
      revisionCount: 0,
      createdAt: now,
      updatedAt: now,
    };

    const invoice = {
      id: generateId('inv'),
      reference: generateRef('INV'),
      orderId: order.id,
      userId: req.user!.id,
      customerName: req.user!.name,
      serviceTitle: service.title,
      amountNgn: service.priceNgn,
      currency: 'NGN' as const,
      status: 'pending' as const,
      paymentMethod: getActivePaymentProvider()
        ? 'Online payment or bank transfer verification'
        : 'Bank transfer verification (gateway pending setup)',
      createdAt: now,
      updatedAt: now,
    };

    db.orders.unshift(order);
    db.invoices.unshift(invoice);
    addNotification(
      db,
      req.user!.id,
      `Order ${order.reference} received`,
      `${service.title} is now queued for review. Invoice ${invoice.reference} (₦${service.priceNgn.toLocaleString()}) is awaiting payment confirmation.`
    );
    notifyStaffAndAdmins(db, `New order ${order.reference}`, `${req.user!.name} requested ${service.title}.`);
    saveDb(db);

    res.status(201).json({ order: stripInternalFieldsForCustomer(order), invoice });
  });

  app.post('/api/orders/:id/cancel', requireAuth, (req: AuthedRequest, res) => {
    const db = loadDb();
    const order = db.orders.find((o) => o.id === req.params.id && o.userId === req.user!.id);
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    if (!['submitted', 'in_review'].includes(order.status)) {
      res.status(400).json({ error: 'Orders already in progress cannot be cancelled online. Please message support.' });
      return;
    }
    order.status = 'cancelled';
    order.updatedAt = new Date().toISOString();
    order.messages.push({
      id: generateId('msg'),
      senderId: req.user!.id,
      senderName: req.user!.name,
      senderRole: req.user!.role,
      text: 'Customer cancelled this request before production began.',
      createdAt: order.updatedAt,
    });
    saveDb(db);
    res.json({ order: stripInternalFieldsForCustomer(order) });
  });

  app.post('/api/orders/:id/revision', requireAuth, (req: AuthedRequest, res) => {
    const db = loadDb();
    const order = db.orders.find((o) => o.id === req.params.id && o.userId === req.user!.id);
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    const note = cleanString(req.body?.note, 1500);
    if (!note) {
      res.status(400).json({ error: 'Please describe the revision you need.' });
      return;
    }
    order.status = 'revision_requested';
    order.revisionCount += 1;
    order.updatedAt = new Date().toISOString();
    order.messages.push({
      id: generateId('msg'),
      senderId: req.user!.id,
      senderName: req.user!.name,
      senderRole: req.user!.role,
      text: `Revision request: ${note}`,
      createdAt: order.updatedAt,
    });
    notifyStaffAndAdmins(db, `Revision requested (${order.reference})`, note.slice(0, 120), order.assignedStaffId);
    saveDb(db);
    res.json({ order: stripInternalFieldsForCustomer(order) });
  });

  app.post('/api/orders/:id/approve', requireAuth, (req: AuthedRequest, res) => {
    const db = loadDb();
    const order = db.orders.find((o) => o.id === req.params.id && o.userId === req.user!.id);
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    order.status = 'completed';
    order.updatedAt = new Date().toISOString();
    order.messages.push({
      id: generateId('msg'),
      senderId: req.user!.id,
      senderName: req.user!.name,
      senderRole: req.user!.role,
      text: 'Customer approved delivery.',
      createdAt: order.updatedAt,
    });
    notifyStaffAndAdmins(db, `Order ${order.reference} approved`, `${req.user!.name} approved delivery.`, order.assignedStaffId);
    saveDb(db);
    res.json({ order: stripInternalFieldsForCustomer(order) });
  });

  app.post('/api/orders/:id/message', requireAuth, (req: AuthedRequest, res) => {
    const db = loadDb();
    const order = db.orders.find((o) => o.id === req.params.id);
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    const isTeam = req.user!.role === 'admin' || req.user!.role === 'staff';
    if (!isTeam && order.userId !== req.user!.id) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }
    const text = cleanString(req.body?.text, 1500);
    if (!text) {
      res.status(400).json({ error: 'Message cannot be empty.' });
      return;
    }
    order.updatedAt = new Date().toISOString();
    order.messages.push({
      id: generateId('msg'),
      senderId: req.user!.id,
      senderName: req.user!.name,
      senderRole: req.user!.role,
      text,
      createdAt: order.updatedAt,
    });
    if (isTeam && order.userId !== req.user!.id) {
      addNotification(db, order.userId, `New update on ${order.reference}`, text.slice(0, 140));
    } else if (!isTeam) {
      notifyStaffAndAdmins(db, `New message on ${order.reference}`, text.slice(0, 120), order.assignedStaffId);
    }
    saveDb(db);
    res.json({ order: isTeam ? order : stripInternalFieldsForCustomer(order) });
  });

  // Documents Vault CRUD
  app.get('/api/documents', requireAuth, (req: AuthedRequest, res) => {
    res.json({ documents: loadDb().documents.filter((d) => d.userId === req.user!.id) });
  });

  app.post('/api/documents', requireAuth, (req: AuthedRequest, res) => {
    const db = loadDb();
    const title = cleanString(req.body?.title, 180);
    const category = cleanString(req.body?.category, 80);
    const content = cleanString(req.body?.content, 16000);
    const disclaimer = cleanString(req.body?.disclaimer, 600);
    const classificationRaw = cleanString(req.body?.classification, 40);
    const classification = (
      ['business', 'draft_legal', 'draft_property', 'assistance_checklist'].includes(classificationRaw)
        ? classificationRaw
        : 'business'
    ) as 'business' | 'draft_legal' | 'draft_property' | 'assistance_checklist';

    if (!title || !content) {
      res.status(400).json({ error: 'Document title and content are required.' });
      return;
    }
    const now = new Date().toISOString();
    const docId = generateId('doc');
    const isDraftLegalWatermark = classification === 'draft_legal' || classification === 'draft_property';
    const templateId = cleanString(req.body?.templateId, 80) || undefined;
    const tpl = templateId ? db.documentTemplates.find((t) => t.id === templateId) : undefined;
    const pricing = tpl ? getTemplateEffectivePrice(tpl, false) : { basePriceNgn: 10000, discountPercent: 0, optionalFeeNgn: 0, totalNgn: 10000 };
    const trialPdf = generateAndStoreDocumentPdf(db, {
      ownerId: req.user!.id,
      documentId: docId,
      title,
      category: category || 'Document Draft',
      body: content,
      disclaimer:
        disclaimer || 'Prepared as a draft by Oriental Digital Services. Verify with a qualified professional where required.',
      isTrialWatermarked: true,
      isDraftLegalWatermark,
    });
    const doc: CustomerDocument = {
      id: docId,
      userId: req.user!.id,
      templateId,
      title,
      category: category || 'Document Draft',
      classification,
      content,
      disclaimer:
        disclaimer || 'Prepared as a draft by Oriental Digital Services. Verify with a qualified professional where required.',
      status: 'draft',
      version: 1,
      priceNgn: pricing.basePriceNgn,
      discountPercent: pricing.discountPercent,
      optionalFeeNgn: Math.max(0, Math.round(Number(tpl?.optionalFeeNgn) || 0)),
      optionalFeeLabel: tpl?.optionalFeeLabel,
      trialEnabled: tpl ? tpl.trialEnabled !== false : true,
      isDraftWatermark: isDraftLegalWatermark,
      trialPdfFileId: trialPdf.fileId,
      paymentStatus: 'unpaid',
      finalStatus: 'awaiting_payment',
      createdAt: now,
      updatedAt: now,
    };
    db.documents.unshift(doc);
    addNotification(db, req.user!.id, 'Trial document saved', `${title} has been saved with a TRIAL SAMPLE watermark.`);
    saveDb(db);
    res.status(201).json({ document: doc });
  });

  app.patch('/api/documents/:id', requireAuth, (req: AuthedRequest, res) => {
    const db = loadDb();
    const doc = db.documents.find((d) => d.id === req.params.id && d.userId === req.user!.id);
    if (!doc) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }
    // Never allow customers to tamper with paymentStatus, cleanPdfFileId, or verified status
    const title = cleanString(req.body?.title, 180);
    const content = cleanString(req.body?.content, 16000);
    let changed = false;
    if (title && title !== doc.title) {
      doc.title = title;
      changed = true;
    }
    if (content && content !== doc.content) {
      doc.content = content;
      changed = true;
    }
    doc.version = (doc.version ?? 1) + 1;
    doc.updatedAt = new Date().toISOString();

    if (changed) {
      // Regenerate watermarked trial PDF so preview stays in sync with customer edits
      const trialPdf = generateAndStoreDocumentPdf(db, {
        ownerId: doc.userId,
        documentId: doc.id,
        title: doc.title,
        category: doc.category,
        body: doc.content,
        disclaimer: doc.disclaimer,
        isTrialWatermarked: true,
        isDraftLegalWatermark: Boolean(doc.isDraftWatermark),
      });
      doc.trialPdfFileId = trialPdf.fileId;
    }
    saveDb(db);
    res.json({ document: doc });
  });

  app.delete('/api/documents/:id', requireAuth, (req: AuthedRequest, res) => {
    const db = loadDb();
    const before = db.documents.length;
    db.documents = db.documents.filter((d) => !(d.id === req.params.id && d.userId === req.user!.id));
    if (db.documents.length === before) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }
    saveDb(db);
    res.json({ ok: true });
  });

  // Protected Document PDF Download (strict trial vs clean enforcement)
  app.get('/api/documents/:id/download', requireAuth, (req: AuthedRequest, res) => {
    const variant = cleanString(String(req.query.variant || 'trial'), 20).toLowerCase();
    const db = loadDb();
    const doc = db.documents.find((d) => d.id === req.params.id);
    if (!doc) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }
    const isAdmin = req.user!.role === 'admin' || req.user!.role === 'staff';
    if (!isAdmin && doc.userId !== req.user!.id) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }

    if (variant === 'clean') {
      if (doc.paymentStatus !== 'confirmed' || !doc.cleanPdfFileId) {
        res.status(403).json({
          error: 'Clean unwatermarked download is locked until your payment is confirmed by an administrator.',
        });
        return;
      }
      const fileRecord = db.files.find((f) => f.id === doc.cleanPdfFileId);
      const bytes = fileRecord ? readLocalFile(fileRecord.storageKey) : null;
      if (!fileRecord || !bytes) {
        res.status(404).json({ error: 'Clean PDF file unavailable.' });
        return;
      }
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${sanitizeOriginalName(fileRecord.originalName)}"`);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'no-store');
      res.send(bytes);
      return;
    }

    // Default / variant=trial — ALWAYS permanently watermarked
    if (doc.trialPdfFileId) {
      const fileRecord = db.files.find((f) => f.id === doc.trialPdfFileId);
      const bytes = fileRecord ? readLocalFile(fileRecord.storageKey) : null;
      if (fileRecord && bytes) {
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename="${sanitizeOriginalName(fileRecord.originalName)}"`);
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cache-Control', 'no-store');
        res.send(bytes);
        return;
      }
    }

    // Fallback: synthesize permanently watermarked trial sample on-the-fly if legacy doc lacks stored trial file
    const buf = renderDocumentPdfBuffer({
      title: doc.title,
      category: doc.category,
      body: doc.content,
      disclaimer: doc.disclaimer,
      companyName: db.siteConfig.companyName,
      isTrialWatermarked: true,
      isDraftLegalWatermark: Boolean(doc.isDraftWatermark),
      watermarkConfig: db.siteConfig.watermarkConfig,
    });
    const safeName = `${doc.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 48) || 'document'}-TRIAL-SAMPLE.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    res.send(buf);
  });

  // Customer submits payment proof for a Trial Document (NEVER auto-confirms)
  app.post('/api/documents/:id/submit-payment', requireAuth, (req: AuthedRequest, res) => {
    const db = loadDb();
    const doc = db.documents.find((d) => d.id === req.params.id && d.userId === req.user!.id);
    if (!doc) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }
    if (doc.paymentStatus === 'confirmed') {
      res.status(400).json({ error: 'Payment for this document is already confirmed.' });
      return;
    }

    const paymentMethodId = cleanString(req.body?.paymentMethodId, 80);
    const activeMethods = (db.siteConfig.paymentMethods || []).filter((m) => m.active);
    const method = activeMethods.find((m) => m.id === paymentMethodId) || activeMethods[0];
    if (!method) {
      res.status(400).json({ error: 'No active payment method is currently available. Please contact support.' });
      return;
    }

    const paymentRef = cleanString(req.body?.paymentRef, 120);
    const paymentNote = cleanString(req.body?.paymentNote, 500);
    const proofFileIdRaw = cleanString(req.body?.proofFileId, 80);
    const applyOptionalFee = Boolean(req.body?.applyOptionalFee);

    if (method.requiresProof && !paymentRef) {
      res.status(400).json({ error: 'Transaction reference or payment confirmation ID is required.' });
      return;
    }

    let proofFileId: string | undefined;
    if (proofFileIdRaw) {
      const ownedFile = db.files.find((f) => f.id === proofFileIdRaw && f.ownerId === req.user!.id);
      if (!ownedFile) {
        res.status(400).json({ error: 'Uploaded proof file was not found in your account.' });
        return;
      }
      proofFileId = ownedFile.id;
    }

    // Lock expected price using stored doc price (or template price if doc had none)
    const tpl = doc.templateId ? db.documentTemplates.find((t) => t.id === doc.templateId) : undefined;
    const pricing = getTemplateEffectivePrice(
      {
        priceNgn: doc.priceNgn ?? tpl?.priceNgn ?? 10000,
        discountPercent: doc.discountPercent ?? tpl?.discountPercent ?? 0,
        optionalFeeNgn: doc.optionalFeeNgn ?? tpl?.optionalFeeNgn ?? 0,
      },
      applyOptionalFee
    );
    const amountNgn = pricing.totalNgn;
    const now = new Date().toISOString();

    let inv = doc.invoiceId ? db.invoices.find((i) => i.id === doc.invoiceId && i.userId === req.user!.id) : undefined;
    if (!inv) {
      inv = {
        id: generateId('inv'),
        reference: generateRef('DOC'),
        orderId: '',
        documentId: doc.id,
        userId: req.user!.id,
        customerName: req.user!.name,
        serviceTitle: `Clean Document: ${doc.title}`,
        amountNgn,
        currency: 'NGN',
        status: 'awaiting_verification',
        paymentMethod: method.name,
        paymentMethodId: method.id,
        paymentNote,
        proofReference: paymentRef,
        proofFileId,
        createdAt: now,
        updatedAt: now,
      };
      db.invoices.unshift(inv);
    } else {
      inv.amountNgn = amountNgn;
      inv.paymentMethod = method.name;
      inv.paymentMethodId = method.id;
      inv.paymentNote = paymentNote;
      inv.proofReference = paymentRef;
      if (proofFileId) inv.proofFileId = proofFileId;
      inv.status = 'awaiting_verification';
      inv.updatedAt = now;
    }

    doc.invoiceId = inv.id;
    doc.paymentMethodId = method.id;
    doc.paymentMethodName = method.name;
    doc.paymentRef = paymentRef;
    doc.paymentProofNote = paymentNote;
    if (proofFileId) doc.paymentProofFileId = proofFileId;
    doc.optionalFeeApplied = applyOptionalFee;
    doc.paymentStatus = 'pending_verification';
    doc.finalStatus = 'awaiting_payment';
    doc.updatedAt = now;

    addNotification(
      db,
      req.user!.id,
      'Payment Submitted — Awaiting Verification',
      `We received your payment submission (${inv.reference}) for "${doc.title}" (₦${amountNgn.toLocaleString()}). Our team will verify and release your clean document shortly.`
    );
    notifyStaffAndAdmins(
      db,
      `Document Payment Pending (${inv.reference})`,
      `${req.user!.name} submitted ₦${amountNgn.toLocaleString()} via ${method.name} for "${doc.title}" (Ref: ${paymentRef || '—'}).`
    );
    addAuditLog(
      db,
      req.user!,
      'SUBMIT_DOCUMENT_PAYMENT',
      `${inv.reference} · doc:${doc.id} · ₦${amountNgn.toLocaleString()} · method:${method.name}`
    );
    saveDb(db);
    res.status(201).json({ document: doc, invoice: inv });
  });

  // Invoices & Optional Online Payments
  app.get('/api/invoices', requireAuth, (req: AuthedRequest, res) => {
    res.json({ invoices: loadDb().invoices.filter((i) => i.userId === req.user!.id) });
  });

  app.post('/api/invoices/:id/submit-proof', requireAuth, (req: AuthedRequest, res) => {
    const db = loadDb();
    const inv = db.invoices.find((i) => i.id === req.params.id && i.userId === req.user!.id);
    if (!inv) {
      res.status(404).json({ error: 'Invoice not found.' });
      return;
    }
    if (inv.status === 'paid') {
      res.status(400).json({ error: 'Invoice is already confirmed as paid.' });
      return;
    }
    const proofReference = cleanString(req.body?.proofReference, 120);
    const paymentNote = cleanString(req.body?.paymentNote, 500);
    const proofFileId = cleanString(req.body?.proofFileId, 80) || undefined;
    if (!proofReference) {
      res.status(400).json({ error: 'Enter your transfer reference or payment confirmation ID.' });
      return;
    }
    if (proofFileId) {
      const ownedFile = db.files.find((f) => f.id === proofFileId && f.ownerId === req.user!.id);
      if (ownedFile) inv.proofFileId = ownedFile.id;
    }
    inv.proofReference = proofReference;
    inv.paymentNote = paymentNote;
    inv.status = 'awaiting_verification';
    inv.updatedAt = new Date().toISOString();

    if (inv.documentId) {
      const doc = db.documents.find((d) => d.id === inv.documentId && d.userId === req.user!.id);
      if (doc && doc.paymentStatus !== 'confirmed') {
        doc.paymentStatus = 'pending_verification';
        doc.paymentRef = proofReference;
        if (inv.proofFileId) doc.paymentProofFileId = inv.proofFileId;
        doc.paymentProofNote = paymentNote;
        doc.updatedAt = inv.updatedAt;
      }
    }

    addNotification(db, req.user!.id, `Payment proof submitted (${inv.reference})`, `Reference "${proofReference}" is awaiting verification.`);
    notifyStaffAndAdmins(db, `Payment proof submitted (${inv.reference})`, `${req.user!.name}: Ref ${proofReference}`);
    saveDb(db);
    res.json({ invoice: inv });
  });

  app.post('/api/payments/initialize', requireAuth, async (req: AuthedRequest, res) => {
    const provider = getActivePaymentProvider();
    if (provider !== 'paystack') {
      res.status(503).json({
        error: 'Online payment gateway is not yet configured. Please use bank transfer verification.',
      });
      return;
    }
    const db = loadDb();
    const inv = db.invoices.find((i) => i.id === cleanString(req.body?.invoiceId, 80) && i.userId === req.user!.id);
    if (!inv) {
      res.status(404).json({ error: 'Invoice not found.' });
      return;
    }
    if (inv.status === 'paid') {
      res.status(400).json({ error: 'Invoice is already paid.' });
      return;
    }
    try {
      const result = await initializePaystackPayment({
        email: req.user!.email,
        amountNgn: inv.amountNgn, // strictly server-side amount
        reference: inv.reference,
        callbackUrl: `${process.env.APP_URL || 'http://localhost:3000'}/dashboard/payments`,
      });
      res.json(result);
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Unable to start payment.' });
    }
  });

  app.get('/api/payments/verify/:reference', requireAuth, async (req: AuthedRequest, res) => {
    if (getActivePaymentProvider() !== 'paystack') {
      res.status(503).json({ error: 'Online gateway not configured.' });
      return;
    }
    const db = loadDb();
    const inv = db.invoices.find((i) => i.reference === req.params.reference && i.userId === req.user!.id);
    if (!inv) {
      res.status(404).json({ error: 'Invoice not found.' });
      return;
    }
    try {
      const verified = await verifyPaystackTransaction(inv.reference);
      if (verified.paid && verified.amountNgn >= inv.amountNgn && verified.currency === 'NGN') {
        inv.paymentMethod = 'Paystack Verified Online Payment';
        finalizePaidInvoiceAndGenerateCleanDoc(
          db,
          inv,
          { id: 'system_paystack', name: 'Paystack Verification', email: 'system@orientalservices.com.ng', role: 'admin' },
          `Online verification confirmed (${inv.reference})`
        );
        saveDb(db);
      }
      res.json({ invoice: inv, verified });
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Verification failed.' });
    }
  });

  // Notifications
  app.get('/api/notifications', requireAuth, (req: AuthedRequest, res) => {
    res.json({ notifications: loadDb().notifications.filter((n) => n.userId === req.user!.id) });
  });

  app.patch('/api/notifications/read-all', requireAuth, (req: AuthedRequest, res) => {
    const db = loadDb();
    for (const n of db.notifications) if (n.userId === req.user!.id) n.read = true;
    saveDb(db);
    res.json({ ok: true });
  });

  app.patch('/api/notifications/:id/read', requireAuth, (req: AuthedRequest, res) => {
    const db = loadDb();
    const n = db.notifications.find((x) => x.id === req.params.id && x.userId === req.user!.id);
    if (!n) {
      res.status(404).json({ error: 'Notification not found.' });
      return;
    }
    n.read = true;
    saveDb(db);
    res.json({ notification: n });
  });

  app.delete('/api/notifications/:id', requireAuth, (req: AuthedRequest, res) => {
    const db = loadDb();
    const before = db.notifications.length;
    db.notifications = db.notifications.filter((x) => !(x.id === req.params.id && x.userId === req.user!.id));
    if (db.notifications.length === before) {
      res.status(404).json({ error: 'Notification not found.' });
      return;
    }
    saveDb(db);
    res.json({ ok: true });
  });

  // ==========================================
  // STAFF OPERATIONS DESK ROUTES
  // ==========================================
  app.post('/api/staff/orders/:id/claim', requireAuth, requirePermission('orders:fulfill'), (req: AuthedRequest, res) => {
    const db = loadDb();
    const order = db.orders.find((o) => o.id === req.params.id);
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    order.assignedStaffId = req.user!.id;
    order.assignedStaffName = req.user!.name;
    if (order.status === 'submitted') order.status = 'in_review';
    order.updatedAt = new Date().toISOString();
    addAuditLog(db, req.user!, 'CLAIM_ORDER', order.reference);
    saveDb(db);
    res.json({ order });
  });

  app.post('/api/staff/orders/:id/internal-note', requireAuth, requirePermission('orders:fulfill'), (req: AuthedRequest, res) => {
    const db = loadDb();
    const order = db.orders.find((o) => o.id === req.params.id);
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    const text = cleanString(req.body?.text, 1500);
    if (!text) {
      res.status(400).json({ error: 'Note text cannot be empty.' });
      return;
    }
    order.internalNotes = order.internalNotes ?? [];
    order.internalNotes.push({
      id: generateId('note'),
      authorId: req.user!.id,
      authorName: req.user!.name,
      text,
      createdAt: new Date().toISOString(),
    });
    order.updatedAt = new Date().toISOString();
    saveDb(db);
    res.json({ order });
  });

  app.post('/api/staff/orders/:id/deliverable', requireAuth, requirePermission('orders:fulfill'), (req: AuthedRequest, res) => {
    const db = loadDb();
    const order = db.orders.find((o) => o.id === req.params.id);
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    const fileId = cleanString(req.body?.fileId, 80);
    const fileRec = db.files.find((f) => f.id === fileId && f.ownerId === req.user!.id);
    if (!fileRec) {
      res.status(404).json({ error: 'Uploaded deliverable file not found.' });
      return;
    }
    fileRec.orderId = order.id;
    order.attachments.push({
      id: generateId('att'),
      fileId: fileRec.id,
      kind: 'deliverable',
      name: fileRec.originalName,
      mimeType: fileRec.mimeType,
      sizeBytes: fileRec.sizeBytes,
      uploadedAt: new Date().toISOString(),
    });
    order.updatedAt = new Date().toISOString();
    addNotification(db, order.userId, `Deliverable uploaded (${order.reference})`, `${fileRec.originalName} is ready in your dashboard.`);
    addAuditLog(db, req.user!, 'UPLOAD_DELIVERABLE', `${order.reference}: ${fileRec.originalName}`);
    saveDb(db);
    res.json({ order });
  });

  app.patch('/api/staff/orders/:id/travel-quote', requireAuth, requirePermission('orders:fulfill'), (req: AuthedRequest, res) => {
    const db = loadDb();
    const order = db.orders.find((o) => o.id === req.params.id);
    if (!order || order.category !== 'travel') {
      res.status(404).json({ error: 'Travel order not found.' });
      return;
    }
    const parsed = travelQuoteSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid quote payload.' });
      return;
    }
    order.travelQuote = {
      options: parsed.data.options,
      validUntil: parsed.data.validUntil,
      supplierNote: parsed.data.supplierNote,
      postedAt: new Date().toISOString(),
      postedBy: req.user!.name,
    };
    if (parsed.data.verifiedBookingRef) {
      order.verifiedBookingRef = parsed.data.verifiedBookingRef;
    }
    order.status = 'in_progress';
    order.updatedAt = new Date().toISOString();
    addNotification(
      db,
      order.userId,
      `Flight quote posted (${order.reference})`,
      `${parsed.data.options.length} verified supplier option(s) are ready to review in your Bookings tab.`
    );
    addAuditLog(db, req.user!, 'POST_TRAVEL_QUOTE', order.reference);
    saveDb(db);
    res.json({ order });
  });

  // ==========================================
  // SUPER ADMIN & SHARED TEAM ROUTES
  // ==========================================
  app.get('/api/admin/overview', requireAuth, requirePermission('orders:read_all'), (_req, res) => {
    const db = loadDb();
    const totalRevenue = db.invoices.filter((i) => i.status === 'paid').reduce((sum, i) => sum + i.amountNgn, 0);
    const pendingRevenue = db.invoices
      .filter((i) => i.status === 'pending' || i.status === 'awaiting_verification')
      .reduce((sum, i) => sum + i.amountNgn, 0);

    const byCategory: Record<string, number> = {};
    const byStatus: Record<string, number> = {};
    for (const o of db.orders) {
      byCategory[o.category] = (byCategory[o.category] || 0) + 1;
      byStatus[o.status] = (byStatus[o.status] || 0) + 1;
    }

    res.json({
      stats: {
        totalCustomers: db.users.filter((u) => u.role === 'customer').length,
        totalStaff: db.users.filter((u) => u.role === 'staff' || u.role === 'admin').length,
        totalOrders: db.orders.length,
        unassignedOrders: db.orders.filter((o) => !o.assignedStaffId && o.status !== 'completed' && o.status !== 'cancelled').length,
        openOrders: db.orders.filter((o) => o.status !== 'completed' && o.status !== 'cancelled').length,
        completedOrders: db.orders.filter((o) => o.status === 'completed').length,
        documentsSaved: db.documents.length,
        newInquiries: db.inquiries.filter((i) => i.status === 'new').length,
        totalRevenueNgn: totalRevenue,
        pendingRevenueNgn: pendingRevenue,
        aiCallsTotal: db.aiLogs.length,
        aiErrorsTotal: db.aiLogs.filter((l) => !l.ok).length,
        activeAiRequests: (db.aiRequests || []).length,
        manualReviewCount: (db.aiRequests || []).filter((r) => r.status === 'needs_manual_review').length,
      },
      byCategory: Object.entries(byCategory).map(([category, count]) => ({ category, count })),
      byStatus: Object.entries(byStatus).map(([status, count]) => ({ status, count })),
      recentAudit: db.auditLogs.slice(0, 15),
    });
  });

  app.get('/api/admin/orders', requireAuth, requirePermission('orders:read_all'), (req, res) => {
    const db = loadDb();
    const page = Number(req.query.page);
    const limit = Number(req.query.limit);
    if (Number.isInteger(page) && page >= 1 && Number.isInteger(limit) && limit >= 1 && limit <= 100) {
      const start = (page - 1) * limit;
      res.json({ orders: db.orders.slice(start, start + limit), total: db.orders.length, page, limit });
      return;
    }
    res.json({ orders: db.orders, total: db.orders.length });
  });

  app.patch('/api/admin/orders/:id', requireAuth, requirePermission('orders:fulfill'), (req: AuthedRequest, res) => {
    const db = loadDb();
    const order = db.orders.find((o) => o.id === req.params.id);
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    const statusRaw = cleanString(req.body?.status, 40) as OrderStatus;
    if (statusRaw && VALID_ORDER_STATUSES.has(statusRaw)) order.status = statusRaw;
    if (typeof req.body?.deliverableSummary === 'string') {
      order.deliverableSummary = cleanString(req.body.deliverableSummary, 2000);
    }
    if (typeof req.body?.assignedStaffId === 'string' && req.user!.role === 'admin') {
      if (req.body.assignedStaffId === '') {
        order.assignedStaffId = undefined;
        order.assignedStaffName = undefined;
      } else {
        const staff = db.users.find(
          (u) => u.id === req.body.assignedStaffId && (u.role === 'staff' || u.role === 'admin')
        );
        if (staff) {
          order.assignedStaffId = staff.id;
          order.assignedStaffName = staff.name;
          addNotification(db, staff.id, `Order ${order.reference} assigned`, `You have been assigned to ${order.serviceTitle}.`);
        }
      }
    }
    order.updatedAt = new Date().toISOString();
    addNotification(db, order.userId, `Order ${order.reference} updated`, `Status is now "${order.status.replace(/_/g, ' ')}".`);
    addAuditLog(db, req.user!, 'UPDATE_ORDER', `${order.reference} → ${order.status}`);
    saveDb(db);
    res.json({ order });
  });

  // Services CRUD
  app.get('/api/admin/services', requireAuth, requirePermission('services:manage'), (_req, res) => {
    res.json({ services: loadDb().services });
  });

  app.post('/api/admin/services', requireAuth, requirePermission('services:manage'), (req: AuthedRequest, res) => {
    const db = loadDb();
    const title = cleanString(req.body?.title, 120);
    const category = cleanString(req.body?.category, 30) as ServiceCategory;
    if (!title || !['design', 'photo', 'document', 'travel', 'internal'].includes(category)) {
      res.status(400).json({ error: 'Valid service title and category are required.' });
      return;
    }
    const service = {
      id: generateId('srv'),
      slug: `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}-${crypto.randomBytes(2).toString('hex')}`,
      title,
      category,
      shortDescription: cleanString(req.body?.shortDescription, 280),
      fullDescription: cleanString(req.body?.fullDescription, 1200) || cleanString(req.body?.shortDescription, 280),
      priceNgn: Math.max(0, Math.round(Number(req.body?.priceNgn) || 0)),
      expressFeeNgn: Math.max(0, Math.round(Number(req.body?.expressFeeNgn) || 0)),
      discountPercent: Math.min(90, Math.max(0, Math.round(Number(req.body?.discountPercent) || 0))),
      turnaround: cleanString(req.body?.turnaround, 80) || '24–48 hours',
      deliverables: Array.isArray(req.body?.deliverables)
        ? req.body.deliverables.slice(0, 12).map((x: unknown) => cleanString(x, 120)).filter(Boolean)
        : [],
      requiredFields: Array.isArray(req.body?.requiredFields)
        ? req.body.requiredFields.slice(0, 12).map((x: unknown) => cleanString(x, 120)).filter(Boolean)
        : [],
      workflowType: category,
      complianceNote: cleanString(req.body?.complianceNote, 400) || undefined,
      published: Boolean(req.body?.published),
      status: (req.body?.published ? 'active' : 'inactive') as 'active' | 'inactive',
      featured: Boolean(req.body?.featured),
    };
    db.services.push(service);
    addAuditLog(db, req.user!, 'CREATE_SERVICE', service.title);
    saveDb(db);
    res.status(201).json({ service });
  });

  app.patch('/api/admin/services/:id', requireAuth, requirePermission('services:manage'), (req: AuthedRequest, res) => {
    const db = loadDb();
    const srv = db.services.find((s) => s.id === req.params.id);
    if (!srv) {
      res.status(404).json({ error: 'Service not found.' });
      return;
    }
    if (typeof req.body?.title === 'string' && req.body.title.trim()) srv.title = cleanString(req.body.title, 120);
    if (typeof req.body?.category === 'string' && ['design', 'photo', 'document', 'travel', 'internal'].includes(req.body.category)) {
      srv.category = req.body.category as ServiceCategory;
      srv.workflowType = srv.category;
    }
    if (typeof req.body?.shortDescription === 'string') srv.shortDescription = cleanString(req.body.shortDescription, 280);
    if (typeof req.body?.fullDescription === 'string') srv.fullDescription = cleanString(req.body.fullDescription, 1400);
    if (typeof req.body?.priceNgn === 'number' && Number.isFinite(req.body.priceNgn) && req.body.priceNgn >= 0) {
      srv.priceNgn = Math.round(req.body.priceNgn);
    }
    if (typeof req.body?.expressFeeNgn === 'number' && Number.isFinite(req.body.expressFeeNgn) && req.body.expressFeeNgn >= 0) {
      srv.expressFeeNgn = Math.round(req.body.expressFeeNgn);
    }
    if (typeof req.body?.discountPercent === 'number' && Number.isFinite(req.body.discountPercent)) {
      srv.discountPercent = Math.min(90, Math.max(0, Math.round(req.body.discountPercent)));
    }
    if (typeof req.body?.turnaround === 'string') srv.turnaround = cleanString(req.body.turnaround, 80);
    if (typeof req.body?.complianceNote === 'string') srv.complianceNote = cleanString(req.body.complianceNote, 500) || undefined;
    if (Array.isArray(req.body?.deliverables)) {
      srv.deliverables = req.body.deliverables.slice(0, 12).map((x: unknown) => cleanString(x, 120)).filter(Boolean);
    }
    if (Array.isArray(req.body?.requiredFields)) {
      srv.requiredFields = req.body.requiredFields.slice(0, 12).map((x: unknown) => cleanString(x, 120)).filter(Boolean);
    }
    if (typeof req.body?.featured === 'boolean') srv.featured = req.body.featured;
    if (typeof req.body?.published === 'boolean') {
      // Publishing a pending_confirmation placeholder requires explicit confirmPlaceholder flag
      if (srv.status === 'pending_confirmation' && req.body.published && !req.body.confirmPlaceholder) {
        res.status(400).json({ error: 'Confirm service scope and compliance note before publishing this placeholder.' });
        return;
      }
      srv.published = req.body.published;
      srv.status = req.body.published ? 'active' : srv.status === 'pending_confirmation' ? 'pending_confirmation' : 'inactive';
    }
    addAuditLog(db, req.user!, 'UPDATE_SERVICE', `${srv.title} (published: ${srv.published})`);
    saveDb(db);
    res.json({ service: srv });
  });

  app.delete('/api/admin/services/:id', requireAuth, requirePermission('services:manage'), (req: AuthedRequest, res) => {
    const db = loadDb();
    const idx = db.services.findIndex((s) => s.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Service not found.' });
      return;
    }
    const removed = db.services[idx];
    db.services.splice(idx, 1);
    addAuditLog(db, req.user!, 'DELETE_SERVICE', removed.title);
    saveDb(db);
    res.json({ ok: true });
  });

  // Site Config
  app.get('/api/admin/site-config', requireAuth, requirePermission('site:manage'), (_req, res) => {
    res.json({ siteConfig: loadDb().siteConfig });
  });

  app.patch('/api/admin/site-config', requireAuth, requirePermission('site:manage'), (req: AuthedRequest, res) => {
    const db = loadDb();
    const body = req.body ?? {};
    const fields: Array<keyof typeof db.siteConfig> = [
      'companyName', 'slogan', 'website', 'whatsappNumber', 'contactEmail', 'officeLocation',
      'heroEyebrow', 'heroTitle', 'heroSubtitle', 'heroImageUrl', 'aboutText', 'currencyDisplay',
      'announcement', 'maintenanceMessage', 'primaryColor', 'accentColor',
      'aiSystemInstructions', 'logoUrl', 'faviconUrl',
    ];
    for (const key of fields) {
      if (typeof body[key] === 'string') {
        const max = key === 'aiSystemInstructions' || key === 'aboutText' ? 2500 : 350;
        if (
          (key === 'logoUrl' || key === 'faviconUrl' || key === 'heroImageUrl') &&
          body[key] &&
          !body[key].startsWith('media:') &&
          !isValidHttpUrl(body[key])
        ) {
          continue;
        }
        (db.siteConfig[key] as string) = cleanString(body[key], max);
      }
    }
    if (typeof body.whatsappNumber === 'string') {
      db.siteConfig.whatsappNumber = body.whatsappNumber.replace(/\D/g, '').slice(0, 16) || '2347068128334';
    }
    if (typeof body.maintenanceMode === 'boolean') db.siteConfig.maintenanceMode = body.maintenanceMode;
    if (body.sectionVisibility && typeof body.sectionVisibility === 'object') {
      db.siteConfig.sectionVisibility = {
        aiHub: body.sectionVisibility.aiHub !== false,
        portfolio: body.sectionVisibility.portfolio !== false,
        services: body.sectionVisibility.services !== false,
        testimonials: body.sectionVisibility.testimonials !== false,
        partnerLogos: body.sectionVisibility.partnerLogos !== false,
        process: body.sectionVisibility.process !== false,
        faq: body.sectionVisibility.faq !== false,
      };
    }
    if (body.aiFeatureModes && typeof body.aiFeatureModes === 'object') {
      const m = (v: unknown) => (v === 'manual_approval' ? 'manual_approval' : 'auto') as 'auto' | 'manual_approval';
      db.siteConfig.aiFeatureModes = {
        chat: m(body.aiFeatureModes.chat),
        brief: m(body.aiFeatureModes.brief),
        document: m(body.aiFeatureModes.document),
        photo: m(body.aiFeatureModes.photo),
      };
    }
    if (Array.isArray(body.partnerLogos)) {
      db.siteConfig.partnerLogos = body.partnerLogos
        .slice(0, 16)
        .filter((item: unknown) => item && typeof item === 'object')
        .map((item: { id?: string; name?: string; subtitle?: string }) => ({
          id: cleanString(item.id, 40) || generateId('ptn'),
          name: cleanString(item.name, 80),
          subtitle: cleanString(item.subtitle, 80) || undefined,
        }))
        .filter((item: { name: string }) => Boolean(item.name));
    }
    if (body.bankDetails && typeof body.bankDetails === 'object') {
      db.siteConfig.bankDetails = {
        bankName: cleanString(body.bankDetails.bankName, 100),
        accountName: cleanString(body.bankDetails.accountName, 120),
        accountNumber: cleanString(body.bankDetails.accountNumber, 40),
        instructions: cleanString(body.bankDetails.instructions, 400),
      };
    }
    if (body.socialLinks && typeof body.socialLinks === 'object') {
      db.siteConfig.socialLinks = {
        instagram: isValidHttpUrl(body.socialLinks.instagram) ? cleanString(body.socialLinks.instagram, 200) : '',
        facebook: isValidHttpUrl(body.socialLinks.facebook) ? cleanString(body.socialLinks.facebook, 200) : '',
        x: isValidHttpUrl(body.socialLinks.x) ? cleanString(body.socialLinks.x, 200) : '',
        linkedin: isValidHttpUrl(body.socialLinks.linkedin) ? cleanString(body.socialLinks.linkedin, 200) : '',
      };
    }
    if (typeof body.animationsEnabled === 'boolean') db.siteConfig.animationsEnabled = body.animationsEnabled;
    if (typeof body.aiAssistantEnabled === 'boolean') db.siteConfig.aiAssistantEnabled = body.aiAssistantEnabled;
    addAuditLog(db, req.user!, 'UPDATE_SITE_CONFIG', db.siteConfig.companyName);
    saveDb(db);
    res.json({ siteConfig: db.siteConfig });
  });

  // Portfolio / Case Studies CRUD
  app.get('/api/admin/portfolio', requireAuth, requirePermission('site:manage'), (_req, res) => {
    const items = [...(loadDb().portfolioItems || [])].sort((a, b) => a.order - b.order);
    res.json({ portfolioItems: items });
  });

  app.post('/api/admin/portfolio', requireAuth, requirePermission('site:manage'), (req: AuthedRequest, res) => {
    const title = cleanString(req.body?.title, 140);
    const category = cleanString(req.body?.category, 80) || 'Graphic Design';
    const rawImg = cleanString(req.body?.imageUrl, 500) || 'media:luxDesignBranding';
    const safeImg = rawImg.startsWith('media:') || isValidHttpUrl(rawImg) || rawImg.startsWith('/api/files/') ? rawImg : 'media:luxDesignBranding';
    if (!title) {
      res.status(400).json({ error: 'Project title is required.' });
      return;
    }
    const db = loadDb();
    const validRoutes = ['services', 'photo-centre', 'document-centre', 'travel', 'ai-design'];
    const targetRoute = validRoutes.includes(req.body?.targetRoute) ? req.body.targetRoute : 'services';
    const item = {
      id: generateId('pf'),
      title,
      category,
      turnaround: cleanString(req.body?.turnaround, 60) || '24–48 hours',
      summary: cleanString(req.body?.summary, 500),
      imageUrl: safeImg,
      targetRoute: targetRoute as 'services' | 'photo-centre' | 'document-centre' | 'travel' | 'ai-design',
      targetCategory: (['design', 'photo', 'document', 'travel', 'all'].includes(req.body?.targetCategory)
        ? req.body.targetCategory
        : 'design') as ServiceCategory | 'all',
      order: db.portfolioItems.length,
      visible: req.body?.visible !== false,
      createdAt: new Date().toISOString(),
    };
    db.portfolioItems.push(item);
    addAuditLog(db, req.user!, 'CREATE_PORTFOLIO', item.title);
    saveDb(db);
    res.status(201).json({ item });
  });

  app.patch('/api/admin/portfolio/:id', requireAuth, requirePermission('site:manage'), (req: AuthedRequest, res) => {
    const db = loadDb();
    const item = db.portfolioItems.find((p) => p.id === req.params.id);
    if (!item) {
      res.status(404).json({ error: 'Portfolio item not found.' });
      return;
    }
    if (typeof req.body?.title === 'string' && req.body.title.trim()) item.title = cleanString(req.body.title, 140);
    if (typeof req.body?.category === 'string') item.category = cleanString(req.body.category, 80) || item.category;
    if (typeof req.body?.turnaround === 'string') item.turnaround = cleanString(req.body.turnaround, 60);
    if (typeof req.body?.summary === 'string') item.summary = cleanString(req.body.summary, 500);
    if (typeof req.body?.imageUrl === 'string' && req.body.imageUrl.trim()) {
      const rawImg = cleanString(req.body.imageUrl, 500);
      if (rawImg.startsWith('media:') || isValidHttpUrl(rawImg) || rawImg.startsWith('/api/files/')) {
        item.imageUrl = rawImg;
      }
    }
    if (typeof req.body?.visible === 'boolean') item.visible = req.body.visible;
    if (typeof req.body?.order === 'number' && Number.isFinite(req.body.order)) item.order = Math.max(0, Math.round(req.body.order));
    addAuditLog(db, req.user!, 'UPDATE_PORTFOLIO', item.title);
    saveDb(db);
    res.json({ item });
  });

  app.delete('/api/admin/portfolio/:id', requireAuth, requirePermission('site:manage'), (req: AuthedRequest, res) => {
    const db = loadDb();
    const target = db.portfolioItems.find((p) => p.id === req.params.id);
    db.portfolioItems = db.portfolioItems.filter((p) => p.id !== req.params.id);
    if (target) addAuditLog(db, req.user!, 'DELETE_PORTFOLIO', target.title);
    saveDb(db);
    res.json({ ok: true });
  });

  // AI Operations & Manual Intervention Queue
  app.get('/api/admin/ai-requests', requireAuth, requirePermission('orders:read_all'), (req, res) => {
    const db = loadDb();
    const statusFilter = cleanString(req.query.status, 40);
    const featureFilter = cleanString(req.query.feature, 30);
    let list = [...(db.aiRequests || [])];
    if (statusFilter && statusFilter !== 'all') list = list.filter((r) => r.status === statusFilter);
    if (featureFilter && featureFilter !== 'all') list = list.filter((r) => r.feature === featureFilter);
    res.json({
      aiRequests: list,
      aiFeatureModes: db.siteConfig.aiFeatureModes,
    });
  });

  app.patch('/api/admin/ai-requests/:id', requireAuth, requirePermission('orders:fulfill'), (req: AuthedRequest, res) => {
    const db = loadDb();
    const rec = (db.aiRequests || []).find((r) => r.id === req.params.id);
    if (!rec) {
      res.status(404).json({ error: 'AI request not found.' });
      return;
    }
    const validStatuses = ['auto_completed', 'needs_manual_review', 'in_progress', 'delivered'];
    if (typeof req.body?.status === 'string' && validStatuses.includes(req.body.status)) {
      rec.status = req.body.status as 'auto_completed' | 'needs_manual_review' | 'in_progress' | 'delivered';
    }
    if (typeof req.body?.manualOverrideOutput === 'string') {
      rec.manualOverrideOutput = req.body.manualOverrideOutput.slice(0, 16000);
    }
    if (typeof req.body?.adminNote === 'string') {
      rec.adminNote = cleanString(req.body.adminNote, 1500);
    }
    if (typeof req.body?.quotedPriceNgn === 'number' && Number.isFinite(req.body.quotedPriceNgn) && req.body.quotedPriceNgn >= 0) {
      rec.quotedPriceNgn = Math.round(req.body.quotedPriceNgn);
    }
    if (typeof req.body?.finalFileId === 'string') {
      const f = db.files.find((x) => x.id === req.body.finalFileId);
      if (f) {
        rec.finalFileId = f.id;
        rec.finalFileName = f.originalName;
      }
    }
    rec.updatedAt = new Date().toISOString();
    if (rec.userId && (req.body?.notifyCustomer || req.body?.status === 'delivered')) {
      addNotification(
        db,
        rec.userId,
        `Update on ${rec.title}`,
        rec.adminNote || `Your AI request status is now "${rec.status.replace(/_/g, ' ')}".`
      );
    }
    addAuditLog(db, req.user!, 'REVIEW_AI_REQUEST', `${rec.title} → ${rec.status}`);
    saveDb(db);
    res.json({ aiRequest: rec });
  });

  // Knowledge Base CRUD
  app.get('/api/admin/knowledge', requireAuth, requirePermission('knowledge:manage'), (_req, res) => {
    res.json({ knowledgeBase: loadDb().knowledgeBase });
  });

  app.post('/api/admin/knowledge', requireAuth, requirePermission('knowledge:manage'), (req: AuthedRequest, res) => {
    const title = cleanString(req.body?.title, 140);
    const category = cleanString(req.body?.category, 60) || 'General';
    const content = cleanString(req.body?.content, 3000);
    if (!title || !content) {
      res.status(400).json({ error: 'Title and content are required.' });
      return;
    }
    const db = loadDb();
    const entry = { id: generateId('kb'), title, category, content, updatedAt: new Date().toISOString() };
    db.knowledgeBase.unshift(entry);
    addAuditLog(db, req.user!, 'ADD_KNOWLEDGE', entry.title);
    saveDb(db);
    res.status(201).json({ entry });
  });

  app.patch('/api/admin/knowledge/:id', requireAuth, requirePermission('knowledge:manage'), (req: AuthedRequest, res) => {
    const db = loadDb();
    const entry = db.knowledgeBase.find((k) => k.id === req.params.id);
    if (!entry) {
      res.status(404).json({ error: 'Entry not found.' });
      return;
    }
    if (typeof req.body?.title === 'string' && req.body.title.trim()) entry.title = cleanString(req.body.title, 140);
    if (typeof req.body?.category === 'string') entry.category = cleanString(req.body.category, 60) || 'General';
    if (typeof req.body?.content === 'string' && req.body.content.trim()) entry.content = cleanString(req.body.content, 3000);
    entry.updatedAt = new Date().toISOString();
    addAuditLog(db, req.user!, 'UPDATE_KNOWLEDGE', entry.title);
    saveDb(db);
    res.json({ entry });
  });

  app.delete('/api/admin/knowledge/:id', requireAuth, requirePermission('knowledge:manage'), (req: AuthedRequest, res) => {
    const db = loadDb();
    db.knowledgeBase = db.knowledgeBase.filter((k) => k.id !== req.params.id);
    addAuditLog(db, req.user!, 'DELETE_KNOWLEDGE', req.params.id);
    saveDb(db);
    res.json({ ok: true });
  });

  // Testimonials & FAQs CRUD
  app.get('/api/admin/testimonials', requireAuth, requirePermission('site:manage'), (_req, res) => {
    res.json({ testimonials: loadDb().testimonials });
  });

  app.post('/api/admin/testimonials', requireAuth, requirePermission('site:manage'), (req: AuthedRequest, res) => {
    const clientName = cleanString(req.body?.clientName, 100);
    const quote = cleanString(req.body?.quote, 600);
    if (!clientName || !quote) {
      res.status(400).json({ error: 'Client name and verified quote are required.' });
      return;
    }
    const db = loadDb();
    const item = {
      id: generateId('tst'),
      clientName,
      role: cleanString(req.body?.role, 80),
      company: cleanString(req.body?.company, 100),
      quote,
      serviceUsed: cleanString(req.body?.serviceUsed, 100),
      rating: parseRating(req.body?.rating),
      verified: req.body?.verified !== false,
      createdAt: new Date().toISOString(),
    };
    db.testimonials.unshift(item);
    addAuditLog(db, req.user!, 'ADD_TESTIMONIAL', item.clientName);
    saveDb(db);
    res.status(201).json({ testimonial: item });
  });

  // Bulk import of genuine client reviews. A row is published only when it is explicitly
  // marked verified: true, so nothing reaches the homepage by default.
  app.post('/api/admin/testimonials/import', requireAuth, requirePermission('site:manage'), (req: AuthedRequest, res) => {
    const rows = Array.isArray(req.body?.testimonials) ? req.body.testimonials : null;
    if (!rows || rows.length === 0 || rows.length > 1000) {
      res.status(400).json({ error: 'Send between 1 and 1000 items in a "testimonials" array.' });
      return;
    }
    const db = loadDb();
    const rejected: Array<{ index: number; reason: string }> = [];
    let added = 0;
    rows.forEach((row: Record<string, unknown>, index: number) => {
      const clientName = cleanString(row?.clientName, 100);
      const quote = cleanString(row?.quote, 600);
      if (!clientName || !quote) {
        rejected.push({ index, reason: 'clientName and quote are required' });
        return;
      }
      const rating = parseRating(row?.rating);
      if (!rating) {
        rejected.push({ index, reason: 'rating must be a whole number from 1 to 5' });
        return;
      }
      db.testimonials.unshift({
        id: generateId('tst'),
        clientName,
        role: cleanString(row?.role, 80),
        company: cleanString(row?.company, 100),
        quote,
        serviceUsed: cleanString(row?.serviceUsed, 100),
        rating,
        verified: row?.verified === true,
        createdAt: new Date().toISOString(),
      });
      added++;
    });
    addAuditLog(db, req.user!, 'IMPORT_TESTIMONIALS', `${added} added, ${rejected.length} rejected`);
    saveDb(db);
    res.status(201).json({ added, rejected });
  });

  app.patch('/api/admin/testimonials/:id', requireAuth, requirePermission('site:manage'), (req: AuthedRequest, res) => {
    const db = loadDb();
    const item = db.testimonials.find((t) => t.id === req.params.id);
    if (!item) {
      res.status(404).json({ error: 'Testimonial not found.' });
      return;
    }
    if (typeof req.body?.verified === 'boolean') item.verified = req.body.verified;
    if (req.body?.rating !== undefined) {
      const rating = parseRating(req.body.rating);
      if (rating) item.rating = rating;
    }
    if (typeof req.body?.quote === 'string' && req.body.quote.trim()) item.quote = cleanString(req.body.quote, 600);
    saveDb(db);
    res.json({ testimonial: item });
  });

  app.delete('/api/admin/testimonials/:id', requireAuth, requirePermission('site:manage'), (req: AuthedRequest, res) => {
    const db = loadDb();
    db.testimonials = db.testimonials.filter((t) => t.id !== req.params.id);
    saveDb(db);
    res.json({ ok: true });
  });

  app.get('/api/admin/faqs', requireAuth, requirePermission('site:manage'), (_req, res) => {
    res.json({ faqs: loadDb().faqs });
  });

  app.post('/api/admin/faqs', requireAuth, requirePermission('site:manage'), (req: AuthedRequest, res) => {
    const question = cleanString(req.body?.question, 240);
    const answer = cleanString(req.body?.answer, 1000);
    if (!question || !answer) {
      res.status(400).json({ error: 'Question and answer are required.' });
      return;
    }
    const db = loadDb();
    const faq = { id: generateId('faq'), question, answer, category: cleanString(req.body?.category, 60) || 'General' };
    db.faqs.push(faq);
    addAuditLog(db, req.user!, 'ADD_FAQ', question.slice(0, 60));
    saveDb(db);
    res.status(201).json({ faq });
  });

  app.patch('/api/admin/faqs/:id', requireAuth, requirePermission('site:manage'), (req: AuthedRequest, res) => {
    const db = loadDb();
    const faq = db.faqs.find((f) => f.id === req.params.id);
    if (!faq) {
      res.status(404).json({ error: 'FAQ not found.' });
      return;
    }
    if (typeof req.body?.question === 'string' && req.body.question.trim()) faq.question = cleanString(req.body.question, 240);
    if (typeof req.body?.answer === 'string' && req.body.answer.trim()) faq.answer = cleanString(req.body.answer, 1000);
    if (typeof req.body?.category === 'string') faq.category = cleanString(req.body.category, 60) || 'General';
    saveDb(db);
    res.json({ faq });
  });

  app.delete('/api/admin/faqs/:id', requireAuth, requirePermission('site:manage'), (req: AuthedRequest, res) => {
    const db = loadDb();
    db.faqs = db.faqs.filter((f) => f.id !== req.params.id);
    saveDb(db);
    res.json({ ok: true });
  });

  // Users, Staff & Inquiries
  app.get('/api/admin/users', requireAuth, requirePermission('users:manage'), (_req, res) => {
    res.json({ users: loadDb().users.map(sanitizeUser) });
  });

  app.post('/api/admin/staff', requireAuth, requirePermission('users:manage'), (req: AuthedRequest, res) => {
    const name = cleanString(req.body?.name, 100);
    const email = cleanString(req.body?.email, 160).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const role = req.body?.role === 'admin' && isOwnerUser(loadDb(), req.user!.id) ? 'admin' : 'staff';
    const department = cleanString(req.body?.department, 60) || 'General Operations';
    if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 10) {
      res.status(400).json({ error: 'Provide name, valid email, and a password of at least 10 characters.' });
      return;
    }
    const db = loadDb();
    if (db.users.some((u) => u.email === email)) {
      res.status(409).json({ error: 'Email already exists.' });
      return;
    }
    const { salt, hash } = hashPassword(password);
    const staff: StoredUser = {
      id: generateId('stf'),
      name,
      email,
      phone: cleanString(req.body?.phone, 32),
      role,
      department,
      passwordSalt: salt,
      passwordHash: hash,
      emailVerified: true,
      mfaEnabled: false,
      active: true,
      createdAt: new Date().toISOString(),
    };
    db.users.push(staff);
    addAuditLog(db, req.user!, 'CREATE_STAFF', `${staff.email} (${role})`);
    saveDb(db);
    res.status(201).json({ user: sanitizeUser(staff) });
  });

  app.patch('/api/admin/users/:id', requireAuth, requirePermission('users:manage'), (req: AuthedRequest, res) => {
    const db = loadDb();
    const user = db.users.find((u) => u.id === req.params.id);
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    const actorIsOwner = isOwnerUser(db, req.user!.id);
    if (user.ownerAccount && (req.body?.active === false || (req.body?.role && req.body.role !== 'admin'))) {
      res.status(400).json({ error: 'The owner account cannot be deactivated or demoted.' });
      return;
    }
    if (user.ownerAccount && !actorIsOwner) {
      res.status(403).json({ error: 'Only the owner can change the owner account.' });
      return;
    }
    if (req.body?.role !== undefined && req.body.role !== user.role && !actorIsOwner) {
      res.status(403).json({ error: 'Only the owner can change account roles.' });
      return;
    }
    if (user.id === req.user!.id && req.body?.active === false) {
      res.status(400).json({ error: 'You cannot deactivate your own active admin session.' });
      return;
    }
    if (user.id === req.user!.id && req.body?.role && req.body.role !== 'admin') {
      res.status(400).json({ error: 'You cannot demote your own admin role.' });
      return;
    }
    if (typeof req.body?.active === 'boolean') {
      user.active = req.body.active;
      if (!user.active) revokeUserSessions(db, user.id);
    }
    const previousRole = user.role;
    if (['customer', 'staff', 'admin'].includes(req.body?.role)) user.role = req.body.role as UserRole;
    if (user.role !== previousRole) {
      addAuditLog(db, req.user!, 'ROLE_CHANGED', `${user.email}: ${previousRole} -> ${user.role}`);
    }
    if (typeof req.body?.department === 'string') user.department = cleanString(req.body.department, 60);
    addAuditLog(db, req.user!, 'UPDATE_USER', `${user.email} (${user.role}, active: ${user.active})`);
    saveDb(db);
    res.json({ user: sanitizeUser(user) });
  });

  app.get('/api/admin/inquiries', requireAuth, requirePermission('inquiries:manage'), (_req, res) => {
    res.json({ inquiries: loadDb().inquiries });
  });

  app.patch('/api/admin/inquiries/:id', requireAuth, requirePermission('inquiries:manage'), (req: AuthedRequest, res) => {
    const db = loadDb();
    const inq = db.inquiries.find((i) => i.id === req.params.id);
    if (!inq) {
      res.status(404).json({ error: 'Inquiry not found.' });
      return;
    }
    if (['new', 'replied', 'archived'].includes(req.body?.status)) {
      inq.status = req.body.status as 'new' | 'replied' | 'archived';
    }
    addAuditLog(db, req.user!, 'UPDATE_INQUIRY', `${inq.email} → ${inq.status}`);
    saveDb(db);
    res.json({ inquiry: inq });
  });

  // Invoices & Document Payment Verification Centre
  app.get('/api/admin/invoices', requireAuth, requirePermission('invoices:manage'), (_req, res) => {
    res.json({ invoices: loadDb().invoices });
  });

  app.get('/api/admin/document-payments', requireAuth, requirePermission('invoices:manage'), (_req, res) => {
    const db = loadDb();
    const payments = db.invoices.map((inv) => {
      const customer = db.users.find((u) => u.id === inv.userId);
      const doc = inv.documentId
        ? db.documents.find((d) => d.id === inv.documentId)
        : db.documents.find((d) => d.invoiceId === inv.id);
      const proofFile = inv.proofFileId ? db.files.find((f) => f.id === inv.proofFileId) : undefined;
      return {
        invoice: inv,
        customer: customer
          ? { id: customer.id, name: customer.name, email: customer.email, phone: customer.phone }
          : { id: inv.userId, name: inv.customerName, email: '', phone: '' },
        document: doc
          ? {
              id: doc.id,
              title: doc.title,
              category: doc.category,
              paymentStatus: doc.paymentStatus,
              finalStatus: doc.finalStatus,
              trialPdfFileId: doc.trialPdfFileId,
              cleanPdfFileId: doc.cleanPdfFileId,
              cleanGeneratedAt: doc.cleanGeneratedAt,
            }
          : null,
        proofFile: proofFile
          ? {
              id: proofFile.id,
              name: proofFile.originalName,
              mimeType: proofFile.mimeType,
              sizeBytes: proofFile.sizeBytes,
            }
          : null,
      };
    });
    res.json({ payments });
  });

  app.patch('/api/admin/invoices/:id', requireAuth, requirePermission('invoices:manage'), (req: AuthedRequest, res) => {
    const db = loadDb();
    const inv = db.invoices.find((i) => i.id === req.params.id);
    if (!inv) {
      res.status(404).json({ error: 'Invoice not found.' });
      return;
    }
    const statusRaw = cleanString(req.body?.status, 40);
    const note = typeof req.body?.verificationNote === 'string'
      ? cleanString(req.body.verificationNote, 400)
      : undefined;

    if (statusRaw === 'paid') {
      const result = finalizePaidInvoiceAndGenerateCleanDoc(db, inv, req.user!, note);
      saveDb(db);
      res.json({
        invoice: inv,
        document: result.document,
        cleanFileId: result.cleanFileId,
        alreadyConfirmed: result.alreadyConfirmed,
      });
      return;
    }

    const allowedStatuses = ['pending', 'awaiting_verification', 'rejected', 'more_info_required', 'refunded'];
    if (allowedStatuses.includes(statusRaw)) {
      inv.status = statusRaw as InvoiceRecord['status'];
    }
    if (note !== undefined) {
      inv.verificationNote = note;
    }
    const now = new Date().toISOString();
    inv.verifiedBy = req.user!.id;
    inv.verifiedByName = req.user!.name;
    inv.verifiedAt = now;
    inv.updatedAt = now;

    const linkedDoc = db.documents.find((d) => d.id === inv.documentId || d.invoiceId === inv.id);
    if (linkedDoc && linkedDoc.paymentStatus !== 'confirmed') {
      if (inv.status === 'rejected') {
        linkedDoc.paymentStatus = 'rejected';
        linkedDoc.finalStatus = 'awaiting_payment';
      } else if (inv.status === 'more_info_required') {
        linkedDoc.paymentStatus = 'more_info_required';
        linkedDoc.finalStatus = 'awaiting_payment';
      } else if (inv.status === 'awaiting_verification') {
        linkedDoc.paymentStatus = 'pending_verification';
      } else if (inv.status === 'pending') {
        linkedDoc.paymentStatus = 'unpaid';
      }
      if (note !== undefined) linkedDoc.adminVerificationNote = note;
      linkedDoc.verifiedBy = req.user!.id;
      linkedDoc.verifiedByName = req.user!.name;
      linkedDoc.verifiedAt = now;
      linkedDoc.updatedAt = now;
    }

    const statusLabel = inv.status.replace(/_/g, ' ');
    addNotification(
      db,
      inv.userId,
      `Payment ${statusLabel} (${inv.reference})`,
      note
        ? `Status: ${statusLabel}. Admin note: ${note}`
        : `Your payment status for ${inv.serviceTitle} is now "${statusLabel}".`
    );
    if (inv.status === 'rejected' || inv.status === 'more_info_required') {
      sendCustomerEmailBestEffort(
        db,
        inv.userId,
        `Payment Update — ${inv.reference}`,
        `Payment status: ${statusLabel}`,
        [
          `Your payment submission (Ref: ${inv.reference}) status is now ${statusLabel}.`,
          ...(note ? [`Admin note: ${note}`] : []),
        ]
      );
    }
    addAuditLog(db, req.user!, 'UPDATE_INVOICE', `${inv.reference} → ${inv.status}${note ? ` (${note.slice(0, 80)})` : ''}`);
    saveDb(db);
    res.json({ invoice: inv, document: linkedDoc });
  });

  // Payment Methods Manager CRUD
  app.get('/api/admin/payment-methods', requireAuth, requirePermission('site:manage'), (_req, res) => {
    const db = loadDb();
    const methods = [...(db.siteConfig.paymentMethods || [])].sort((a, b) => a.order - b.order);
    res.json({ paymentMethods: methods });
  });

  app.post('/api/admin/payment-methods', requireAuth, requirePermission('site:manage'), (req: AuthedRequest, res) => {
    const name = cleanString(req.body?.name, 100);
    if (!name) {
      res.status(400).json({ error: 'Payment method name is required.' });
      return;
    }
    const typeRaw = cleanString(req.body?.type, 40);
    const type: PaymentMethodType = ['bank_transfer', 'bank_deposit', 'payment_gateway', 'other'].includes(typeRaw)
      ? (typeRaw as PaymentMethodType)
      : 'bank_transfer';
    const db = loadDb();
    const existing = db.siteConfig.paymentMethods || [];
    const method: PaymentMethodConfig = {
      id: generateId('pm'),
      name,
      type,
      active: req.body?.active !== false,
      bankName: cleanString(req.body?.bankName, 120) || undefined,
      accountName: cleanString(req.body?.accountName, 140) || undefined,
      accountNumber: cleanString(req.body?.accountNumber, 60) || undefined,
      instructions: cleanString(req.body?.instructions, 600) || undefined,
      additionalInfo: cleanString(req.body?.additionalInfo, 400) || undefined,
      gatewayProvider: cleanString(req.body?.gatewayProvider, 80) || undefined,
      requiresProof: req.body?.requiresProof !== false,
      order: Number.isFinite(Number(req.body?.order)) ? Number(req.body.order) : existing.length + 1,
    };
    db.siteConfig.paymentMethods = [...existing, method];
    addAuditLog(db, req.user!, 'CREATE_PAYMENT_METHOD', method.name);
    saveDb(db);
    res.status(201).json({ paymentMethod: method });
  });

  app.patch('/api/admin/payment-methods/:id', requireAuth, requirePermission('site:manage'), (req: AuthedRequest, res) => {
    const db = loadDb();
    const methods = db.siteConfig.paymentMethods || [];
    const method = methods.find((m) => m.id === req.params.id);
    if (!method) {
      res.status(404).json({ error: 'Payment method not found.' });
      return;
    }
    if (typeof req.body?.name === 'string' && req.body.name.trim()) method.name = cleanString(req.body.name, 100);
    if (typeof req.body?.type === 'string' && ['bank_transfer', 'bank_deposit', 'payment_gateway', 'other'].includes(req.body.type)) {
      method.type = req.body.type as PaymentMethodType;
    }
    if (typeof req.body?.active === 'boolean') method.active = req.body.active;
    if (typeof req.body?.requiresProof === 'boolean') method.requiresProof = req.body.requiresProof;
    if (typeof req.body?.bankName === 'string') method.bankName = cleanString(req.body.bankName, 120) || undefined;
    if (typeof req.body?.accountName === 'string') method.accountName = cleanString(req.body.accountName, 140) || undefined;
    if (typeof req.body?.accountNumber === 'string') method.accountNumber = cleanString(req.body.accountNumber, 60) || undefined;
    if (typeof req.body?.instructions === 'string') method.instructions = cleanString(req.body.instructions, 600) || undefined;
    if (typeof req.body?.additionalInfo === 'string') method.additionalInfo = cleanString(req.body.additionalInfo, 400) || undefined;
    if (typeof req.body?.gatewayProvider === 'string') method.gatewayProvider = cleanString(req.body.gatewayProvider, 80) || undefined;
    if (Number.isFinite(Number(req.body?.order))) method.order = Math.round(Number(req.body.order));

    addAuditLog(db, req.user!, 'UPDATE_PAYMENT_METHOD', `${method.name} (active: ${method.active})`);
    saveDb(db);
    res.json({ paymentMethod: method });
  });

  app.delete('/api/admin/payment-methods/:id', requireAuth, requirePermission('site:manage'), (req: AuthedRequest, res) => {
    const db = loadDb();
    const before = (db.siteConfig.paymentMethods || []).length;
    db.siteConfig.paymentMethods = (db.siteConfig.paymentMethods || []).filter((m) => m.id !== req.params.id);
    if (db.siteConfig.paymentMethods.length === before) {
      res.status(404).json({ error: 'Payment method not found.' });
      return;
    }
    addAuditLog(db, req.user!, 'DELETE_PAYMENT_METHOD', req.params.id);
    saveDb(db);
    res.json({ ok: true });
  });

  // Watermark Configuration Studio APIs
  app.get('/api/admin/watermark-config', requireAuth, requirePermission('site:manage'), (_req, res) => {
    const db = loadDb();
    res.json({ watermarkConfig: normalizeWatermarkConfig(db.siteConfig.watermarkConfig) });
  });

  app.patch('/api/admin/watermark-config', requireAuth, requirePermission('site:manage'), (req: AuthedRequest, res) => {
    const db = loadDb();
    const merged: Partial<WatermarkConfig> = {
      ...normalizeWatermarkConfig(db.siteConfig.watermarkConfig),
      ...(req.body && typeof req.body === 'object' ? req.body : {}),
    };
    const next = normalizeWatermarkConfig(merged);
    db.siteConfig.watermarkConfig = next;
    addAuditLog(db, req.user!, 'UPDATE_WATERMARK_CONFIG', `"${next.wording}" opacity:${next.opacity} angle:${next.rotationAngle}`);
    saveDb(db);
    res.json({ watermarkConfig: next });
  });

  app.post('/api/admin/watermark-preview', requireAuth, requirePermission('site:manage'), (req: AuthedRequest, res) => {
    const db = loadDb();
    const previewCfg = normalizeWatermarkConfig({
      ...normalizeWatermarkConfig(db.siteConfig.watermarkConfig),
      ...(req.body && typeof req.body === 'object' ? req.body : {}),
    });
    const sampleBody = [
      'SAMPLE BUSINESS AGREEMENT PREVIEW',
      '',
      'This preview document demonstrates exactly how the permanently embedded watermark appears across multi-page trial PDFs downloaded by customers before payment verification.',
      '',
      '1. Scope of Trial Access',
      'Every AI document category allows customers to inspect formatting, clause structure, and layout while carrying a heavy diagonal watermark directly inside the PDF content stream.',
      '',
      '2. Watermark Persistence',
      'Because this watermark is written natively into the server-generated PDF bytes, it cannot be hidden or stripped through browser inspection tools or CSS overrides.',
      '',
      '3. Clean Document Release',
      'Once an authorized administrator manually confirms the customer’s payment proof inside the Payment Verification Centre, the platform automatically generates and unlocks a clean unwatermarked final PDF.',
    ].join('\n');
    const buf = renderDocumentPdfBuffer({
      title: 'Trial Watermark Live Sample Preview',
      category: 'Admin Watermark Verification',
      body: sampleBody,
      disclaimer: 'This is a server-generated preview confirming your current watermark configuration.',
      companyName: db.siteConfig.companyName,
      isTrialWatermarked: true,
      watermarkConfig: previewCfg,
    });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="watermark-sample-preview.pdf"');
    res.setHeader('Cache-Control', 'no-store');
    res.send(buf);
  });

  // Document Templates CRUD
  app.get('/api/admin/templates', requireAuth, requirePermission('templates:manage'), (_req, res) => {
    res.json({ templates: loadDb().documentTemplates });
  });

  app.post('/api/admin/templates', requireAuth, requirePermission('templates:manage'), (req: AuthedRequest, res) => {
    const title = cleanString(req.body?.title, 140);
    const category = cleanString(req.body?.category, 80) || 'Business Documents';
    const summary = cleanString(req.body?.summary, 400);
    const classificationRaw = cleanString(req.body?.classification, 40);
    const classification = (
      ['business', 'draft_legal', 'draft_property', 'assistance_checklist'].includes(classificationRaw)
        ? classificationRaw
        : 'business'
    ) as 'business' | 'draft_legal' | 'draft_property' | 'assistance_checklist';
    if (!title) {
      res.status(400).json({ error: 'Template title is required.' });
      return;
    }
    const db = loadDb();
    const tpl: DocumentTemplate = {
      id: generateId('tpl'),
      slug: `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${crypto.randomBytes(2).toString('hex')}`,
      title,
      category,
      summary,
      classification,
      requiresReview: Boolean(req.body?.requiresReview),
      active: req.body?.active !== false,
      priceNgn: Math.max(0, Math.round(Number(req.body?.priceNgn) || 10000)),
      discountPercent: Math.min(90, Math.max(0, Number(req.body?.discountPercent) || 0)),
      optionalFeeNgn: Math.max(0, Math.round(Number(req.body?.optionalFeeNgn) || 0)),
      optionalFeeLabel: cleanString(req.body?.optionalFeeLabel, 80) || undefined,
      trialEnabled: req.body?.trialEnabled !== false,
      fields: Array.isArray(req.body?.fields) ? req.body.fields.slice(0, 12) : [],
    };
    db.documentTemplates.push(tpl);
    addAuditLog(db, req.user!, 'CREATE_TEMPLATE', tpl.title);
    saveDb(db);
    res.status(201).json({ template: tpl });
  });

  app.patch('/api/admin/templates/:id', requireAuth, requirePermission('templates:manage'), (req: AuthedRequest, res) => {
    const db = loadDb();
    const tpl = db.documentTemplates.find((t) => t.id === req.params.id);
    if (!tpl) {
      res.status(404).json({ error: 'Template not found.' });
      return;
    }
    if (typeof req.body?.title === 'string' && req.body.title.trim()) tpl.title = cleanString(req.body.title, 140);
    if (typeof req.body?.category === 'string' && req.body.category.trim()) tpl.category = cleanString(req.body.category, 80);
    if (typeof req.body?.summary === 'string') tpl.summary = cleanString(req.body.summary, 400);
    if (typeof req.body?.active === 'boolean') tpl.active = req.body.active;
    if (typeof req.body?.requiresReview === 'boolean') tpl.requiresReview = req.body.requiresReview;
    if (typeof req.body?.trialEnabled === 'boolean') tpl.trialEnabled = req.body.trialEnabled;
    if (req.body?.priceNgn !== undefined) {
      tpl.priceNgn = Math.max(0, Math.round(Number(req.body.priceNgn) || 0));
    }
    if (req.body?.discountPercent !== undefined) {
      tpl.discountPercent = Math.min(90, Math.max(0, Number(req.body.discountPercent) || 0));
    }
    if (req.body?.optionalFeeNgn !== undefined) {
      tpl.optionalFeeNgn = Math.max(0, Math.round(Number(req.body.optionalFeeNgn) || 0));
    }
    if (typeof req.body?.optionalFeeLabel === 'string') {
      tpl.optionalFeeLabel = cleanString(req.body.optionalFeeLabel, 80) || undefined;
    }
    addAuditLog(
      db,
      req.user!,
      'UPDATE_TEMPLATE',
      `${tpl.title} (active:${tpl.active}, trial:${tpl.trialEnabled !== false}, price:${tpl.priceNgn ?? 0})`
    );
    saveDb(db);
    res.json({ template: tpl });
  });

  app.delete('/api/admin/templates/:id', requireAuth, requirePermission('templates:manage'), (req: AuthedRequest, res) => {
    const db = loadDb();
    db.documentTemplates = db.documentTemplates.filter((t) => t.id !== req.params.id);
    addAuditLog(db, req.user!, 'DELETE_TEMPLATE', req.params.id);
    saveDb(db);
    res.json({ ok: true });
  });

  // ==========================================
  // OWNER DATA CONTROL
  // Owner account only. Every destructive action needs a current authenticator code,
  // a typed confirmation, and a snapshot of the data file taken first.
  // ==========================================
  const reauthOwner = (req: AuthedRequest, res: Response): boolean => {
    const db = loadDb();
    const owner = db.users.find((u) => u.id === req.user!.id);
    if (!confirmTotp(owner, req.body?.totpCode)) {
      addAuditLog(db, req.user!, 'OWNER_REAUTH_FAILED', req.path);
      saveDb(db);
      res.status(403).json({ error: 'Enter the current 6-digit code from your authenticator app to continue.' });
      return false;
    }
    return true;
  };

  app.get('/api/owner/backups', requireAuth, requireOwnerSession(), (_req, res) => {
    res.json({ backups: listBackupFiles() });
  });

  app.post('/api/owner/backups', requireAuth, requireOwnerSession(), ownerLimiter, (req: AuthedRequest, res) => {
    if (!reauthOwner(req, res)) return;
    const name = snapshotBeforeChange('manual');
    const db = loadDb();
    addAuditLog(db, req.user!, 'BACKUP_CREATED', name ?? 'none');
    saveDb(db);
    res.status(201).json({ backup: name });
  });

  app.post('/api/owner/export', requireAuth, requireOwnerSession(), ownerLimiter, (req: AuthedRequest, res) => {
    if (!reauthOwner(req, res)) return;
    const db = loadDb();
    const data = buildExport(db);
    const total = Object.values(countRecords(data)).reduce((sum, n) => sum + n, 0);
    addAuditLog(db, req.user!, 'DATA_EXPORT', `${total} records`);
    saveDb(db);
    res.json({ format: 'ods-export', version: 1, exportedAt: new Date().toISOString(), data });
  });

  app.post('/api/owner/import/validate', requireAuth, requireOwnerSession(), ownerLimiter, (req: AuthedRequest, res) => {
    if (!reauthOwner(req, res)) return;
    const check = checkImport(req.body?.data ?? req.body?.export?.data, req.user!.email);
    res.json({ valid: check.errors.length === 0, errors: check.errors, counts: check.counts });
  });

  app.post('/api/owner/import/apply', requireAuth, requireOwnerSession(), ownerLimiter, (req: AuthedRequest, res) => {
    if (!reauthOwner(req, res)) return;
    if (req.body?.confirm !== 'REPLACE ALL DATA') {
      res.status(400).json({ error: 'Type REPLACE ALL DATA exactly to confirm.' });
      return;
    }
    const check = checkImport(req.body?.data ?? req.body?.export?.data, req.user!.email);
    if (!check.db) {
      res.status(400).json({ error: check.errors[0] || 'The file is not valid.', errors: check.errors });
      return;
    }
    const snapshot = snapshotBeforeChange('before-import');
    const next = check.db;
    next.users = ensureOwnerAccount(next.users);
    const total = Object.values(check.counts).reduce((sum, n) => sum + n, 0);
    addAuditLog(next, req.user!, 'DATA_IMPORT', `${total} records; snapshot ${snapshot ?? 'none'}`);
    saveDb(next);
    res.json({ imported: check.counts, snapshot, signedOut: true });
  });

  app.post('/api/owner/reset', requireAuth, requireOwnerSession(), ownerLimiter, (req: AuthedRequest, res) => {
    if (!reauthOwner(req, res)) return;
    if (req.body?.confirm !== 'RESET OPERATIONS') {
      res.status(400).json({ error: 'Type RESET OPERATIONS exactly to confirm.' });
      return;
    }
    const snapshot = snapshotBeforeChange('before-reset');
    const db = loadDb();
    const removed = resetOperations(db);
    addAuditLog(db, req.user!, 'RESET_OPERATIONS', JSON.stringify(removed));
    saveDb(db);
    res.json({ removed, snapshot });
  });

  app.get('/api/admin/audit', requireAuth, requirePermission('audit:read'), (_req, res) => {
    const db = loadDb();
    res.json({ auditLogs: db.auditLogs, aiLogs: db.aiLogs });
  });

  app.get('/api/admin/system-status', requireAuth, requirePermission('system:read'), (_req, res) => {
    const db = loadDb();
    res.json({
      uptimeSeconds: Math.floor((Date.now() - STARTED_AT) / 1000),
      activeSessions: db.sessions.filter((s) => s.expiresAt > Date.now()).length,
      storedFiles: db.files.length,
      backupsCount: countBackups(),
      integrations: {
        geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
        paymentProvider: getActivePaymentProvider() || 'manual_transfer',
        liveFlights: isLiveFlightApiConfigured(),
        emailDelivery: isEmailDeliveryEnabled(),
        cloudStorage: isCloudStorageConfigured(),
        liveSms: Boolean(process.env.SMS_PROVIDER_URL?.trim()),
      },
    });
  });

  // Centralized error handler for API errors & Multer limits
  app.use((err: Error & { status?: number; code?: string }, _req: Request, res: Response, _next: NextFunction) => {
    if (err?.code === 'LIMIT_FILE_SIZE') {
      res.status(413).json({ error: 'Uploaded file exceeds the 10MB limit.' });
      return;
    }
    logger.error('Unhandled server error', { error: err?.message || 'unknown' });
    res.status(err?.status || 500).json({ error: 'An unexpected server error occurred.' });
  });

  return app;
}

async function startServer(): Promise<void> {
  const app = createApp();
  const isProduction = process.env.NODE_ENV === 'production';

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, '..', 'dist');
    const altDistDir = path.resolve(__dirname, 'dist');
    const resolvedDist = fs.existsSync(distDir) ? distDir : altDistDir;

    if (fs.existsSync(resolvedDist)) {
      app.use(
        '/assets',
        express.static(path.join(resolvedDist, 'assets'), {
          maxAge: '365d',
          immutable: true,
        })
      );
      app.use(express.static(resolvedDist, { index: false }));
      app.get('*', (req, res, next) => {
        if (
          req.path.startsWith('/api/') ||
          req.path.startsWith('/mail/') ||
          req.path === '/numbers' ||
          req.path === '/sms'
        ) {
          next();
          return;
        }
        res.setHeader('Cache-Control', 'no-cache');
        res.sendFile(path.join(resolvedDist, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    logger.info(`Oriental Digital Services server listening on http://0.0.0.0:${PORT}`);
  });
}

// Start only when executed directly (allows importing createApp in tests)
const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  void startServer();
}
