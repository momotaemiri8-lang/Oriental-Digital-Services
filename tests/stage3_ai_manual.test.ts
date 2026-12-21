import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { AiServiceError, runAssistantChat } from '../server/gemini.ts';
import { parsePathname, buildPath } from '../src/utils/router.ts';

describe('Stage 3: AI safety and manual route', () => {
  it('refuses AI calls without a key using a customer-safe message', async () => {
    const saved = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    try {
      await assert.rejects(
        runAssistantChat({
          siteConfig: {} as never,
          publishedServices: [],
          knowledgeBase: [],
          message: 'hello',
        }),
        (err: unknown) =>
          err instanceof AiServiceError &&
          !/Settings|Secrets|GEMINI_API_KEY/.test(err.message)
      );
    } finally {
      if (saved !== undefined) process.env.GEMINI_API_KEY = saved;
    }
  });

  it('routes /manual to the manual view and back', () => {
    assert.equal(parsePathname('/manual', '').route, 'manual');
    assert.equal(buildPath('manual'), '/manual');
  });
});
