import { SYSTEM_PROMPT } from './anthropic-provider.js';
import { ollamaSettings, ollamaChat } from './ollama-provider.js';

/**
 * The same shape the Anthropic provider asks for, adjusted for small local
 * models: `scorer` is a plain string ("" for none) because a nullable union
 * lets them wander instead of answering, the reasoning is length-capped, and
 * the verdict comes first so the model commits before it explains.
 */
const GUESS_SCHEMA = {
  type: 'object',
  properties: {
    is_guess: { type: 'boolean' },
    guesses: {
      type: 'array',
      maxItems: 5,
      items: {
        type: 'object',
        properties: {
          date: { type: 'string', description: 'YYYY-MM-DD' },
          home_team: { type: 'string' },
          away_team: { type: 'string' },
          home_score: { type: 'integer' },
          away_score: { type: 'integer' },
          scorer: { type: 'string', description: 'Predicted goalscorer, or "" if none given' },
        },
        required: ['date', 'home_team', 'away_team', 'home_score', 'away_score', 'scorer'],
        additionalProperties: false,
      },
    },
    reasoning: { type: 'string', maxLength: 200 },
  },
  required: ['is_guess', 'guesses', 'reasoning'],
  additionalProperties: false,
};

const GUESS_TIMEOUT_MS = 180000;

/**
 * Local (Ollama) implementation of the AI diagnosis provider — see ./index.js
 * for the contract. Turns a forum post the regex parser could not read into
 * guess line(s) in the canonical format. A SUGGESTION only: the review UI puts
 * it in the edit box, the parser re-validates it, and a human saves it.
 *
 * @param {string} rawText
 * @param {number} defaultYear
 * @param {object} [opts] - per-call overrides of the Ollama settings
 * @returns {Promise<{ isGuess: boolean, reasoning: string, suggestion: string, model: string }>}
 */
export async function ollamaGuessProvider(rawText, defaultYear = new Date().getFullYear(), opts = {}) {
  // Writing out whole guess lines takes an 8B model ~30s even when loaded,
  // plus ~50s to load it cold — far past the 60s that suits scorer picks.
  const settings = ollamaSettings({ timeoutMs: GUESS_TIMEOUT_MS, ...opts });

  const parsed = await ollamaChat({
    ...settings,
    schema: GUESS_SCHEMA,
    numPredict: 400,
    system: SYSTEM_PROMPT,
    user: `Default year if a date is ambiguous: ${defaultYear}\n\nPost text:\n${rawText}`,
  });

  const guesses = Array.isArray(parsed.guesses) ? parsed.guesses : [];
  const suggestion = guesses
    .filter((g) => g && g.date && g.home_team && g.away_team)
    .map((g) => {
      const scorer = typeof g.scorer === 'string' ? g.scorer.trim() : '';
      return `${g.date}, ${g.home_team} - ${g.away_team}, ${g.home_score}-${g.away_score}${scorer ? ', ' + scorer : ''}`;
    })
    .join('\n');

  return {
    isGuess: parsed.is_guess === true && suggestion !== '',
    reasoning: typeof parsed.reasoning === 'string' ? parsed.reasoning : '',
    suggestion,
    model: settings.model,
  };
}
