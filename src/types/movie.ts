export type AppMode = 'shelf' | 'roulette' | 'bracket';

export type SortOrder =
  | 'title'
  | 'title-desc'
  | 'year-desc'
  | 'year-asc'
  | 'rating-desc'
  | 'runtime-asc'
  | 'genre-asc'
  | 'unwatched-first'
  | 'shelf';

export interface Movie {
  id: string;
  title: string;
  year: number;
  director: string;
  genres: string[];
  vibes: string[];
  runtimeMin: number;
  rating: string; // MPAA/content rating e.g. 'PG-13', 'R'
  userScore?: number; // optional 1-10 or 1-5 collection score
  format: 'DVD' | 'Blu-ray' | '4K UHD' | 'Criterion';
  synopsis: string;
  coverUrl?: string;
  accentColor: string; // spine/cover visual palette hex
  spineColor: string;
  watched: boolean;
  notes?: string;
  shelfLocation?: string;
  addedAt: string;
}

export interface ShelfFilter {
  query: string;
  genre: string;
  vibe: string;
  decade: string;
  format: string;
  watched: 'all' | 'unwatched' | 'watched';
  sortBy: SortOrder;
}

export interface RoulettePlayer {
  name: string;
  picks: Movie[];
  eliminatedId: string | null;
}

export type RoulettePhase = 'setup' | 'eliminate' | 'showdown' | 'winner';

export interface RouletteState {
  phase: RoulettePhase;
  useFilteredPool: boolean;
  player1: RoulettePlayer;
  player2: RoulettePlayer;
  finalEliminatedIds: string[];
  winner: Movie | null;
}

export interface BracketMatchup {
  id: string;
  roundIndex: number; // 0 = first round
  matchIndex: number;
  seedA: Movie | null;
  seedB: Movie | null;
  winnerId: string | null;
  isBye?: boolean;
}

export interface BracketState {
  size: 16 | 32;
  rounds: BracketMatchup[][];
  champion: Movie | null;
  useFilteredPool: boolean;
  createdAt: string;
}

export interface SheetConnection {
  spreadsheetId: string;
  spreadsheetTitle: string;
  sheetName: string;
  availableSheets: string[];
  lastSyncedAt: string | null;
  rowCount: number;
}

export type CameraPreset = 'overview' | 'browse' | 'left' | 'right';
