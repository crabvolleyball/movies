import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceBracketWinner,
  findNextPlayableMatchup,
  generateBracket,
  getBracketProgress,
  getRoundLabel,
} from './bracket';
import { STARTER_MOVIES } from '../data/starterMovies';

test('generateBracket builds full 16 and 32 movie tournaments', () => {
  const b16 = generateBracket(STARTER_MOVIES, 16);
  assert.equal(b16.rounds.length, 4);
  assert.equal(b16.rounds[0].length, 8);
  assert.equal(b16.rounds[3].length, 1);
  assert.equal(getRoundLabel(0, 4), 'Round of 16');
  assert.equal(getRoundLabel(3, 4), 'Championship Final');

  const b32 = generateBracket(STARTER_MOVIES, 32);
  assert.equal(b32.rounds.length, 5);
  assert.equal(b32.rounds[0].length, 16);
  assert.equal(getRoundLabel(0, 5), 'Round of 32');
});

test('advancing every matchup crowns a champion and handles changed earlier picks', () => {
  let bracket = generateBracket(STARTER_MOVIES.slice(0, 16), 16);
  assert.equal(getBracketProgress(bracket).total, 15);

  while (true) {
    const next = findNextPlayableMatchup(bracket);
    if (!next) break;
    bracket = advanceBracketWinner(
      bracket,
      next.roundIndex,
      next.matchIndex,
      next.matchup.seedA!.id
    );
  }

  assert.ok(bracket.champion !== null);
  assert.equal(getBracketProgress(bracket).completed, 15);

  // Changing round 0 matchup 0 pick to seedB invalidates downstream picks cleanly
  const firstMatch = bracket.rounds[0][0];
  const updated = advanceBracketWinner(bracket, 0, 0, firstMatch.seedB!.id);
  assert.equal(updated.rounds[1][0].seedA?.id, firstMatch.seedB!.id);
  assert.equal(updated.champion, null);
});
