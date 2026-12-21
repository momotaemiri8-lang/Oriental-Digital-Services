import crypto from 'node:crypto';

export const OTP_TTL_MS = 10 * 60 * 1000;
export const OTP_MAX_ATTEMPTS = 5;
export const RESEND_COOLDOWN_MS = 60 * 1000;
export const PUZZLE_TTL_MS = 3 * 60 * 1000;
const PUZZLE_MAX_TRIES = 3;

const SHAPES = ['circle', 'square', 'triangle', 'diamond', 'star', 'hexagon'] as const;
const COLOURS = ['gold', 'ivory', 'slate', 'emerald', 'rose', 'sky'] as const;
export type PuzzleShape = (typeof SHAPES)[number];
export type PuzzleColour = (typeof COLOURS)[number];
export interface PuzzleTile { index: number; shape: PuzzleShape; colour: PuzzleColour }
export interface PuzzlePublic { challengeId: string; prompt: string; tiles: PuzzleTile[]; expiresInSeconds: number }

interface PuzzleRecord { answer: number[]; expiresAt: number; tries: number }
const puzzles = new Map<string, PuzzleRecord>();

const testMode = () => process.env.NODE_ENV === 'test';
// Keys codes to this process unless OTP_SECRET is set; pending sign-ups simply expire on restart.
const otpSecret = process.env.OTP_SECRET?.trim() || crypto.randomBytes(32).toString('hex');
const testOtps = new Map<string, string>();

function pick<T>(items: readonly T[]): T {
  return items[crypto.randomInt(items.length)];
}

function shuffle<T>(items: T[]): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

function prunePuzzles(now = Date.now()): void {
  for (const [id, record] of puzzles) {
    if (record.expiresAt < now) puzzles.delete(id);
  }
}

/** Nine tiles; the user selects every tile matching the prompt. Answers never leave the server. */
export function createPuzzle(): PuzzlePublic {
  prunePuzzles();
  const shape = pick(SHAPES);
  const colour = pick(COLOURS);
  const matches = 3 + crypto.randomInt(2);
  const answer = shuffle(Array.from({ length: 9 }, (_, i) => i))
    .slice(0, matches)
    .sort((a, b) => a - b);
  const tiles: PuzzleTile[] = Array.from({ length: 9 }, (_, index) => {
    if (answer.includes(index)) return { index, shape, colour };
    let s = pick(SHAPES);
    let c = pick(COLOURS);
    // Distractors can share one attribute but never both, so the puzzle has a single correct reading.
    while (s === shape && c === colour) {
      s = pick(SHAPES);
      c = pick(COLOURS);
    }
    return { index, shape: s, colour: c };
  });
  const challengeId = crypto.randomBytes(16).toString('hex');
  puzzles.set(challengeId, { answer, expiresAt: Date.now() + PUZZLE_TTL_MS, tries: 0 });
  return {
    challengeId,
    prompt: `Select all ${matches} ${colour} ${shape}s`,
    tiles,
    expiresInSeconds: PUZZLE_TTL_MS / 1000,
  };
}

/** Single use: a solved or exhausted puzzle is discarded. */
export function verifyPuzzle(challengeId: string, selected: number[]): boolean {
  prunePuzzles();
  const record = puzzles.get(challengeId);
  if (!record) return false;
  const chosen = [...new Set(selected)].sort((a, b) => a - b);
  const correct = chosen.length === record.answer.length && chosen.every((v, i) => v === record.answer[i]);
  if (correct) {
    puzzles.delete(challengeId);
    return true;
  }
  record.tries += 1;
  if (record.tries >= PUZZLE_MAX_TRIES) puzzles.delete(challengeId);
  return false;
}

export function generateOtp(): string {
  return crypto.randomInt(0, 1_000_000).toString().padStart(6, '0');
}

export function hashOtp(code: string, pendingId: string): string {
  return crypto.createHmac('sha256', otpSecret).update(`${pendingId}:${code}`).digest('hex');
}

export function verifyOtpHash(code: string, pendingId: string, expectedHash: string): boolean {
  const a = Buffer.from(hashOtp(code, pendingId), 'hex');
  const b = Buffer.from(expectedHash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// ----- test-only hooks: inert outside NODE_ENV=test -----
export function peekPuzzleAnswer(challengeId: string): number[] | undefined {
  if (!testMode()) return undefined;
  return puzzles.get(challengeId)?.answer;
}

export function recordOtpForTest(email: string, code: string): void {
  if (testMode()) testOtps.set(email, code);
}

export function peekOtpForTest(email: string): string {
  return testOtps.get(email) ?? '';
}
