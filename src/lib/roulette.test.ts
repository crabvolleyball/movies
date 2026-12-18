import test from 'node:test';
import assert from 'node:assert/strict';
import {
  crownRouletteWinner,
  eliminatePlayerChoice,
  getRemainingRouletteMovies,
  spinFinalistTiebreaker,
  spinRouletteChoices,
  toggleFinalElimination,
} from './roulette';
import { STARTER_MOVIES } from '../data/starterMovies';

const seededRng = (() => {
  let s = 42;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
})();

test('spinRouletteChoices draws 3 distinct choices per player from collection', () => {
  const state = spinRouletteChoices(STARTER_MOVIES, 'Tommy', 'Jordan', false, seededRng);
  assert.equal(state.phase, 'eliminate');
  assert.equal(state.player1.name, 'Tommy');
  assert.equal(state.player2.name, 'Jordan');
  assert.equal(state.player1.picks.length, 3);
  assert.equal(state.player2.picks.length, 3);

  const ids = new Set([
    ...state.player1.picks.map((m) => m.id),
    ...state.player2.picks.map((m) => m.id),
  ]);
  assert.equal(ids.size, 6);
});

test('each player eliminating 1 choice transitions to showdown with 2 left each', () => {
  let state = spinRouletteChoices(STARTER_MOVIES, 'Tommy', 'Jordan', false, seededRng);
  state = eliminatePlayerChoice(state, 'player1', state.player1.picks[0].id);
  assert.equal(state.phase, 'eliminate');

  state = eliminatePlayerChoice(state, 'player2', state.player2.picks[1].id);
  assert.equal(state.phase, 'showdown');

  const remaining = getRemainingRouletteMovies(state);
  assert.equal(remaining.player1Remaining.length, 2);
  assert.equal(remaining.player2Remaining.length, 2);
  assert.equal(remaining.allFinalists.length, 4);
});

test('showdown elimination narrows to 1 winner or crowns directly', () => {
  let state = spinRouletteChoices(STARTER_MOVIES, 'A', 'B', false, seededRng);
  state = eliminatePlayerChoice(state, 'player1', state.player1.picks[0].id);
  state = eliminatePlayerChoice(state, 'player2', state.player2.picks[0].id);

  const { allFinalists } = getRemainingRouletteMovies(state);
  // Eliminate 3 of 4 finalists -> crowns the last remaining movie
  state = toggleFinalElimination(state, allFinalists[0].id);
  state = toggleFinalElimination(state, allFinalists[1].id);
  assert.equal(state.phase, 'showdown');
  state = toggleFinalElimination(state, allFinalists[2].id);
  assert.equal(state.phase, 'winner');
  assert.equal(state.winner?.id, allFinalists[3].id);

  // Direct crown and tiebreaker also work
  let s2 = spinRouletteChoices(STARTER_MOVIES, 'A', 'B', false, seededRng);
  s2 = eliminatePlayerChoice(s2, 'player1', s2.player1.picks[0].id);
  s2 = eliminatePlayerChoice(s2, 'player2', s2.player2.picks[0].id);
  const direct = crownRouletteWinner(s2, s2.player1.picks[1].id);
  assert.equal(direct.phase, 'winner');
  assert.equal(direct.winner?.id, s2.player1.picks[1].id);

  const spun = spinFinalistTiebreaker(s2, seededRng);
  assert.equal(spun.phase, 'winner');
  assert.ok(spun.winner !== null);
});
