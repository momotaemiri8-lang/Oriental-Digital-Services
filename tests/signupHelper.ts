import { peekOtpForTest, peekPuzzleAnswer } from '../server/signupVerification.ts';

/** Completes the real sign-up flow in tests: solve puzzle, read the code, confirm. */
export async function registerViaSignup(
  baseUrl: string,
  body: { name: string; email: string; phone: string; password: string }
): Promise<{ status: number; json: () => Promise<unknown> }> {
  const headers = { 'Content-Type': 'application/json' };
  const puzzle = (await (await fetch(`${baseUrl}/api/auth/puzzle`)).json()) as { challengeId: string };
  const selected = peekPuzzleAnswer(puzzle.challengeId) ?? [];
  const start = await fetch(`${baseUrl}/api/auth/signup/start`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ ...body, challengeId: puzzle.challengeId, selected }),
  });
  if (start.status !== 202) return { status: start.status, json: () => start.json() };
  const { pendingId } = (await start.json()) as { pendingId: string };
  const code = peekOtpForTest(body.email.toLowerCase());
  const verify = await fetch(`${baseUrl}/api/auth/signup/verify`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ pendingId, code }),
  });
  return { status: verify.status, json: () => verify.json() };
}
