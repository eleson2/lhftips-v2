import { test, describe } from 'node:test';
import assert from 'node:assert';
import { diagnoseGuessWithAI, AIProviderDisabledError } from '../src/parsers/ai/index.js';
import { anthropicProvider } from '../src/parsers/ai/anthropic-provider.js';

describe('AI provider for unparsed posts (local Ollama)', () => {
  test('diagnoseGuessWithAI asks the local Ollama server and formats its answer as guess lines', async () => {
    const realFetch = globalThis.fetch;
    let calledUrl = null;
    globalThis.fetch = async (url, init) => {
      calledUrl = url;
      const body = JSON.parse(init.body);
      assert.ok(body.format && body.messages.length === 2);
      return {
        ok: true,
        json: async () => ({ message: { content: JSON.stringify({
          is_guess: true,
          guesses: [{ date: '2026-09-19', home_team: 'Luleå', away_team: 'Frölunda', home_score: 3, away_score: 2, scorer: 'Omark' }],
          reasoning: 'One guess.',
        }) } }),
      };
    };
    try {
      const r = await diagnoseGuessWithAI('19/9 Luleå-Frölunda 3-2 Omark', 2026);
      assert.match(String(calledUrl), /\/api\/chat$/);
      assert.strictEqual(r.isGuess, true);
      assert.strictEqual(r.suggestion, '2026-09-19, Luleå - Frölunda, 3-2, Omark');
    } finally {
      globalThis.fetch = realFetch;
    }
  });

  test('the concrete anthropicProvider also rejects directly (the call is commented out, not just unwired)', async () => {
    await assert.rejects(() => anthropicProvider('some text', 2026), AIProviderDisabledError);
  });
});
