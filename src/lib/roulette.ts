import type { Movie, RouletteState } from '../types/movie';

export function shuffleWithRng<T>(items: T[], rng: () => number = Math.random): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function createInitialRouletteState(
  player1Name = 'Alex',
  player2Name = 'Sam',
  useFilteredPool = false
): RouletteState {
  return {
    phase: 'setup',
    useFilteredPool,
    player1: {
      name: player1Name,
      picks: [],
      eliminatedId: null,
    },
    player2: {
      name: player2Name,
      picks: [],
      eliminatedId: null,
    },
    finalEliminatedIds: [],
    winner: null,
  };
}

export function spinRouletteChoices(
  pool: Movie[],
  player1Name: string,
  player2Name: string,
  useFilteredPool = false,
  rng: () => number = Math.random
): RouletteState {
  const cleanP1 = player1Name.trim() || 'Player 1';
  const cleanP2 = player2Name.trim() || 'Player 2';

  if (pool.length === 0) {
    return createInitialRouletteState(cleanP1, cleanP2, useFilteredPool);
  }

  const shuffled = shuffleWithRng(pool, rng);
  let p1Picks: Movie[] = [];
  let p2Picks: Movie[] = [];

  if (shuffled.length >= 6) {
    p1Picks = shuffled.slice(0, 3);
    p2Picks = shuffled.slice(3, 6);
  } else {
    // Allow wrap-around without duplicate within same player's 3 choices when pool < 6
    const p1Pool = shuffleWithRng(pool, rng);
    const p2Pool = shuffleWithRng(pool, rng);
    p1Picks = p1Pool.slice(0, Math.min(3, p1Pool.length));
    p2Picks = p2Pool.slice(0, Math.min(3, p2Pool.length));
  }

  return {
    phase: 'eliminate',
    useFilteredPool,
    player1: {
      name: cleanP1,
      picks: p1Picks,
      eliminatedId: null,
    },
    player2: {
      name: cleanP2,
      picks: p2Picks,
      eliminatedId: null,
    },
    finalEliminatedIds: [],
    winner: null,
  };
}

export function eliminatePlayerChoice(
  state: RouletteState,
  playerKey: 'player1' | 'player2',
  movieId: string
): RouletteState {
  if (state.phase !== 'eliminate') return state;

  const targetPlayer = state[playerKey];
  const existsInPicks = targetPlayer.picks.some((m) => m.id === movieId);
  if (!existsInPicks) return state;

  const nextEliminated = targetPlayer.eliminatedId === movieId ? null : movieId;
  const nextState: RouletteState = {
    ...state,
    [playerKey]: {
      ...targetPlayer,
      eliminatedId: nextEliminated,
    },
  };

  // Both players have eliminated 1 of their 3 choices -> 2 left each
  if (nextState.player1.eliminatedId && nextState.player2.eliminatedId) {
    return {
      ...nextState,
      phase: 'showdown',
      finalEliminatedIds: [],
      winner: null,
    };
  }

  return nextState;
}

export function getRemainingRouletteMovies(state: RouletteState): {
  player1Remaining: Movie[];
  player2Remaining: Movie[];
  allFinalists: Movie[];
} {
  const player1Remaining = state.player1.picks.filter(
    (m) => m.id !== state.player1.eliminatedId
  );
  const player2Remaining = state.player2.picks.filter(
    (m) => m.id !== state.player2.eliminatedId
  );

  // Deduplicate if pool was < 6
  const seen = new Set<string>();
  const allFinalists: Movie[] = [];
  for (const m of [...player1Remaining, ...player2Remaining]) {
    if (!seen.has(m.id) && !state.finalEliminatedIds.includes(m.id)) {
      seen.add(m.id);
      allFinalists.push(m);
    }
  }

  return { player1Remaining, player2Remaining, allFinalists };
}

export function toggleFinalElimination(state: RouletteState, movieId: string): RouletteState {
  if (state.phase !== 'showdown') return state;
  const { allFinalists } = getRemainingRouletteMovies(state);
  const isAlreadyEliminated = state.finalEliminatedIds.includes(movieId);

  if (isAlreadyEliminated) {
    return {
      ...state,
      finalEliminatedIds: state.finalEliminatedIds.filter((id) => id !== movieId),
    };
  }

  // Keep at least 1 finalist standing; if eliminating leaves 1, crown that 1!
  if (allFinalists.length <= 1) return state;

  const nextEliminated = [...state.finalEliminatedIds, movieId];
  const remainingAfter = allFinalists.filter((m) => m.id !== movieId);
  if (remainingAfter.length === 1) {
    return {
      ...state,
      finalEliminatedIds: nextEliminated,
      phase: 'winner',
      winner: remainingAfter[0],
    };
  }

  return {
    ...state,
    finalEliminatedIds: nextEliminated,
  };
}

export function crownRouletteWinner(state: RouletteState, movieId: string): RouletteState {
  const { allFinalists } = getRemainingRouletteMovies(state);
  const chosen = allFinalists.find((m) => m.id === movieId);
  if (!chosen) return state;

  return {
    ...state,
    phase: 'winner',
    winner: chosen,
  };
}

export function spinFinalistTiebreaker(
  state: RouletteState,
  rng: () => number = Math.random
): RouletteState {
  const { allFinalists } = getRemainingRouletteMovies(state);
  if (allFinalists.length === 0) return state;
  const idx = Math.floor(rng() * allFinalists.length);
  return {
    ...state,
    phase: 'winner',
    winner: allFinalists[idx],
  };
}
