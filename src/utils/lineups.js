import { readFileSync, writeFileSync, existsSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const LINEUPS_PATH = join(__dirname, '..', '..', 'data', 'lineups.json');

/**
 * Every player who dressed in each game, both teams, keyed by swehockey game id.
 *
 * A game's lineup never changes once it is played, so this is fetched once per
 * game and kept. Its use is to recognise opponents: a guessed scorer who played
 * for the other team but did not score is a plain miss, not a name to ask about.
 *
 * @returns {{ version:number, games:Record<string,string[]> }}
 */
export function loadLineups() {
  if (!existsSync(LINEUPS_PATH)) return { version: 1, games: {} };
  try {
    const raw = JSON.parse(readFileSync(LINEUPS_PATH, 'utf-8'));
    return { version: raw.version ?? 1, games: raw.games ?? {} };
  } catch (error) {
    console.error(`Warning: could not read lineups ${LINEUPS_PATH}: ${error.message}`);
    return { version: 1, games: {} };
  }
}

export function saveLineups(store) {
  writeFileSync(LINEUPS_PATH, JSON.stringify(store, null, 2) + '\n', 'utf-8');
}

export function hasLineup(store, gameId) {
  return Array.isArray(store.games[String(gameId)]) && store.games[String(gameId)].length > 0;
}

export function setLineup(store, gameId, names) {
  store.games[String(gameId)] = names;
}

/** Every name in every stored lineup. */
export function allLineupPlayers(store = loadLineups()) {
  const names = new Set();
  for (const list of Object.values(store.games)) for (const n of list) names.add(n);
  return names;
}
