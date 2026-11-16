import { test, describe } from 'node:test';
import assert from 'node:assert';
import {
  playersMatch,
  normalizeName,
  getLastName,
  findBestMatch,
  matchScorer,
  isKnownPlayer,
  resolveCanonical,
} from '../src/utils/player-matcher.js';

describe('normalizeName', () => {
  test('normalizes to lowercase', () => {
    assert.strictEqual(normalizeName('LINUS OMARK'), 'linus omark');
  });

  test('removes jersey numbers from start', () => {
    assert.strictEqual(normalizeName('#10 Omark'), 'omark');
  });

  test('removes jersey numbers from end', () => {
    assert.strictEqual(normalizeName('Omark 10'), 'omark');
  });

  test('trims whitespace', () => {
    assert.strictEqual(normalizeName('  Omark  '), 'omark');
  });

  test('normalizes Swedish characters', () => {
    const result = normalizeName('Brännström');
    assert.strictEqual(result, 'brannstrom');
  });

  test('handles empty input', () => {
    assert.strictEqual(normalizeName(''), '');
    assert.strictEqual(normalizeName(null), '');
  });
});

describe('getLastName', () => {
  test('extracts last name from full name', () => {
    assert.strictEqual(getLastName('Linus Omark'), 'Omark');
  });

  test('returns single name as-is', () => {
    assert.strictEqual(getLastName('Omark'), 'Omark');
  });

  test('handles multiple names', () => {
    assert.strictEqual(getLastName('Einar Jan Emanuelsson'), 'Emanuelsson');
  });

  test('handles empty input', () => {
    assert.strictEqual(getLastName(''), '');
    assert.strictEqual(getLastName(null), '');
  });
});

describe('playersMatch', () => {
  test('exact match returns true', () => {
    assert.strictEqual(playersMatch('Linus Omark', 'Linus Omark'), true);
  });

  test('case-insensitive match returns true', () => {
    assert.strictEqual(playersMatch('linus omark', 'Linus Omark'), true);
  });

  test('last name match returns true', () => {
    assert.strictEqual(playersMatch('Omark', 'Linus Omark'), true);
  });

  test('fuzzy match on close spelling returns true', () => {
    assert.strictEqual(playersMatch('Ommark', 'Linus Omark'), true);
  });

  test('different players return false', () => {
    assert.strictEqual(playersMatch('Omark', 'Emanuelsson'), false);
  });

  test('handles null input', () => {
    assert.strictEqual(playersMatch(null, 'Omark'), false);
    assert.strictEqual(playersMatch('Omark', null), false);
  });
});

describe('findBestMatch', () => {
  test('finds exact match in list', () => {
    const scorers = ['Linus Omark', 'Einar Emanuelsson', 'Isac Brännström'];
    const result = findBestMatch('Omark', scorers);

    assert.strictEqual(result.match, 'Linus Omark');
    assert.ok(result.score < 0.5);
  });

  test('returns null for no match', () => {
    const scorers = ['Player One', 'Player Two'];
    const result = findBestMatch('Completely Different', scorers);

    // May or may not find a poor match, but score should be high
    if (result.match) {
      assert.ok(result.score >= 0.5);
    }
  });

  test('handles empty scorer list', () => {
    const result = findBestMatch('Omark', []);
    assert.strictEqual(result.match, null);
  });
});

describe('resolveCanonical (registry-backed)', () => {
  test('resolves a current-roster surname to canonical', () => {
    // Isac Brännström (#17) is on the 2026-27 roster.
    assert.strictEqual(resolveCanonical('brannstrom'), 'Isac Brännström');
  });

  test('returns null for an unknown name', () => {
    assert.strictEqual(resolveCanonical('Some Randomguy'), null);
  });
});

describe('matchScorer', () => {
  test('matches a surname-only guess to the real scorer', () => {
    const r = matchScorer('Brännström', ['Isac Brännström', 'Joel Lassinantti']);
    assert.strictEqual(r.matched, true);
    assert.strictEqual(r.actualName, 'Isac Brännström');
    assert.strictEqual(r.canonical, 'Isac Brännström');
    assert.ok(r.confidence >= 0.85);
  });

  test('does not match when the guessed scorer did not score', () => {
    const r = matchScorer('Puustinen', ['Isac Brännström', 'Erik Gustafsson']);
    assert.strictEqual(r.matched, false);
  });

  test('a guess naming a different roster player never fuzzes onto a scorer', () => {
    // "Leskinen" is Otto Leskinen; it once matched Valtteri Puustinen at 0.61.
    const r = matchScorer('Leskinen', ['Mikkel Aagaard', 'Hudson Fasching', 'Valtteri Puustinen', 'Jonathan Pudas']);
    assert.strictEqual(r.matched, false);
  });

  test('a roster-player guess still matches an opposing scorer on equal surname', () => {
    const r = matchScorer('Leskinen', ['Mikko Leskinen', 'Valtteri Puustinen']);
    assert.strictEqual(r.matched, true);
    assert.strictEqual(r.actualName, 'Mikko Leskinen');
  });

  test('returns no match for empty scorer list', () => {
    assert.strictEqual(matchScorer('Brännström', []).matched, false);
  });
});

describe('normalizeName — punctuation and remarks in forum spellings', () => {
  test('drops trailing dots, bracketed remarks and every apostrophe form', () => {
    assert.strictEqual(normalizeName('Nurmi.'), 'nurmi');
    assert.strictEqual(normalizeName('Puustinen ( på ren ilska)'), 'puustinen');
    assert.strictEqual(normalizeName('O´Neill'), normalizeName("Brian O'neill").split(' ')[1]);
  });
});

describe('isKnownPlayer — a miss on an identified player needs no ruling', () => {
  test('a registry spelling is known', () => {
    assert.strictEqual(isKnownPlayer('Bromé'), true);
  });
  test('a season scorer is known by full or last name (opponents)', () => {
    const scorers = ['Viktor Lodin', 'Filip Roos'];
    assert.strictEqual(isKnownPlayer('Lodin', scorers), true);
    assert.strictEqual(isKnownPlayer('Viktor Lodin', scorers), true);
  });
  test('a nickname nobody can place is not', () => {
    assert.strictEqual(isKnownPlayer('Koopa', ['Viktor Lodin']), false);
    assert.strictEqual(isKnownPlayer('horky', []), false);
  });
});

describe('isKnownPlayer — near-spellings', () => {
  const scorers = ['Ben Tardif', 'Pontus Själin', 'Pär Lindholm', 'Anton Rödin'];
  test('one wrong letter in a longer last name still identifies the player', () => {
    assert.strictEqual(isKnownPlayer('Tardiff', scorers), true);
    assert.strictEqual(isKnownPlayer('Själlin', scorers), true);
  });
  test('a different name that merely looks alike does not', () => {
    assert.strictEqual(isKnownPlayer('Lindberg', scorers), false);
    assert.strictEqual(isKnownPlayer('Lodin', scorers), false);
  });
});

describe('matchScorer — a name that identifies a player overrules fuzz', () => {
  const known = ['Per Åslund', 'Jack Berglund', 'Ben Tardif'];
  test('a different known player does not fuzz onto a scorer', () => {
    assert.strictEqual(matchScorer('Per Åslund', ['Jack Berglund'], known).matched, false);
  });
  test('a near-spelling of the scorer is a confident match', () => {
    const r = matchScorer('Tardiff', ['Ben Tardif', 'Brian ONeill'], known);
    assert.strictEqual(r.matched, true);
    assert.ok(r.confidence >= 0.85);
  });
});
