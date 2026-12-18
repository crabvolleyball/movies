import type { BracketMatchup, BracketState, Movie } from '../types/movie';
import { shuffleWithRng } from './roulette';

export function getRoundLabel(roundIndex: number, totalRounds: number): string {
  const remainingRounds = totalRounds - roundIndex;
  switch (remainingRounds) {
    case 1:
      return 'Championship Final';
    case 2:
      return 'Semifinals';
    case 3:
      return 'Quarterfinals';
    case 4:
      return 'Round of 16';
    case 5:
      return 'Round of 32';
    default:
      return `Round ${roundIndex + 1}`;
  }
}

export function generateBracket(
  pool: Movie[],
  size: 16 | 32,
  useFilteredPool = false,
  rng: () => number = Math.random
): BracketState {
  const totalRounds = Math.log2(size);
  const shuffled = shuffleWithRng(pool, rng).slice(0, size);

  // Build Round 0 pairings; if pool < size, distribute BYE slots cleanly
  const firstRoundCount = size / 2;
  const round0: BracketMatchup[] = [];

  // Standard pairing: if fewer than size, fill seedA first across all matchups then seedB
  const slots: Array<Movie | null> = new Array(size).fill(null);
  for (let i = 0; i < shuffled.length; i++) {
    // Interleave so BYEs don't bunch up at the end
    const targetIndex = i < firstRoundCount ? i * 2 : (i - firstRoundCount) * 2 + 1;
    slots[targetIndex] = shuffled[i];
  }

  for (let m = 0; m < firstRoundCount; m++) {
    const seedA = slots[m * 2];
    const seedB = slots[m * 2 + 1];
    const isBye = Boolean((seedA && !seedB) || (!seedA && seedB));
    const autoWinner = isBye ? (seedA?.id ?? seedB?.id ?? null) : null;
    round0.push({
      id: `r0-m${m}`,
      roundIndex: 0,
      matchIndex: m,
      seedA,
      seedB,
      winnerId: autoWinner,
      isBye,
    });
  }

  const rounds: BracketMatchup[][] = [round0];
  for (let r = 1; r < totalRounds; r++) {
    const prevRound = rounds[r - 1];
    const matchCount = prevRound.length / 2;
    const currentRound: BracketMatchup[] = [];
    for (let m = 0; m < matchCount; m++) {
      const left = prevRound[m * 2];
      const right = prevRound[m * 2 + 1];
      const seedA = resolveWinnerMovie(left);
      const seedB = resolveWinnerMovie(right);
      currentRound.push({
        id: `r${r}-m${m}`,
        roundIndex: r,
        matchIndex: m,
        seedA,
        seedB,
        winnerId: null,
      });
    }
    rounds.push(currentRound);
  }

  return {
    size,
    rounds,
    champion: null,
    useFilteredPool,
    createdAt: new Date().toISOString(),
  };
}

function resolveWinnerMovie(matchup: BracketMatchup): Movie | null {
  if (!matchup.winnerId) return null;
  if (matchup.seedA?.id === matchup.winnerId) return matchup.seedA;
  if (matchup.seedB?.id === matchup.winnerId) return matchup.seedB;
  return null;
}

export function advanceBracketWinner(
  state: BracketState,
  roundIndex: number,
  matchIndex: number,
  winnerId: string
): BracketState {
  const rounds = state.rounds.map((round) => round.map((m) => ({ ...m })));
  const target = rounds[roundIndex]?.[matchIndex];
  if (!target) return state;

  const chosen =
    target.seedA?.id === winnerId
      ? target.seedA
      : target.seedB?.id === winnerId
        ? target.seedB
        : null;

  if (!chosen) return state;

  target.winnerId = chosen.id;

  // Propagate forward and clear invalidated downstream picks
  let currRound = roundIndex;
  let currMatch = matchIndex;

  while (currRound + 1 < rounds.length) {
    const nextRound = currRound + 1;
    const nextMatchIndex = Math.floor(currMatch / 2);
    const isTopSlot = currMatch % 2 === 0;
    const nextMatch = rounds[nextRound][nextMatchIndex];
    const sourceMatch = rounds[currRound][currMatch];
    const propagatedMovie = resolveWinnerMovie(sourceMatch);

    if (isTopSlot) {
      if (nextMatch.seedA?.id !== propagatedMovie?.id) {
        nextMatch.seedA = propagatedMovie;
        if (nextMatch.winnerId && nextMatch.winnerId !== nextMatch.seedB?.id) {
          nextMatch.winnerId = null;
        }
      }
    } else {
      if (nextMatch.seedB?.id !== propagatedMovie?.id) {
        nextMatch.seedB = propagatedMovie;
        if (nextMatch.winnerId && nextMatch.winnerId !== nextMatch.seedA?.id) {
          nextMatch.winnerId = null;
        }
      }
    }

    // Also clear further rounds if nextMatch winner was cleared
    if (!nextMatch.winnerId) {
      clearDownstreamFrom(rounds, nextRound, nextMatchIndex);
      break;
    }

    currRound = nextRound;
    currMatch = nextMatchIndex;
  }

  const finalRound = rounds[rounds.length - 1];
  const finalMatch = finalRound[0];
  const champion = finalMatch ? resolveWinnerMovie(finalMatch) : null;

  return {
    ...state,
    rounds,
    champion,
  };
}

function clearDownstreamFrom(
  rounds: BracketMatchup[][],
  roundIndex: number,
  matchIndex: number
) {
  let currRound = roundIndex;
  let currMatch = matchIndex;
  while (currRound + 1 < rounds.length) {
    const nextRound = currRound + 1;
    const nextMatchIndex = Math.floor(currMatch / 2);
    const isTopSlot = currMatch % 2 === 0;
    const nextMatch = rounds[nextRound][nextMatchIndex];
    if (isTopSlot) {
      nextMatch.seedA = null;
    } else {
      nextMatch.seedB = null;
    }
    nextMatch.winnerId = null;
    currRound = nextRound;
    currMatch = nextMatchIndex;
  }
}

export function findNextPlayableMatchup(
  state: BracketState
): { roundIndex: number; matchIndex: number; matchup: BracketMatchup } | null {
  for (let r = 0; r < state.rounds.length; r++) {
    for (let m = 0; m < state.rounds[r].length; m++) {
      const matchup = state.rounds[r][m];
      if (matchup.seedA && matchup.seedB && !matchup.winnerId) {
        return { roundIndex: r, matchIndex: m, matchup };
      }
    }
  }
  return null;
}

export function getBracketProgress(state: BracketState): {
  completed: number;
  total: number;
} {
  let completed = 0;
  let total = 0;
  for (const round of state.rounds) {
    for (const match of round) {
      if (!match.isBye) {
        total++;
        if (match.winnerId) completed++;
      }
    }
  }
  return { completed, total };
}
