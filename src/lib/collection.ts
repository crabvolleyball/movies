import type { Movie, ShelfFilter } from '../types/movie';

export const DEFAULT_FILTER: ShelfFilter = {
  query: '',
  genre: 'All',
  vibe: 'All',
  decade: 'All',
  format: 'All',
  watched: 'all',
  sortBy: 'title',
};

export const SORT_OPTIONS: Array<{ value: ShelfFilter['sortBy']; label: string }> = [
  { value: 'title', label: 'A – Z (Title)' },
  { value: 'title-desc', label: 'Z – A (Title)' },
  { value: 'year-desc', label: 'Newest Year' },
  { value: 'year-asc', label: 'Oldest Year' },
  { value: 'rating-desc', label: 'Highest Rated' },
  { value: 'runtime-asc', label: 'Shortest Runtime' },
  { value: 'genre-asc', label: 'By Genre (A – Z)' },
  { value: 'unwatched-first', label: 'Unwatched First' },
  { value: 'shelf', label: 'Original Sheet Order' },
];

export function getDecadeLabel(year: number): string {
  if (!Number.isFinite(year) || year <= 0) return 'Unknown';
  const decade = Math.floor(year / 10) * 10;
  return `${decade}s`;
}

export function extractFacets(movies: Movie[]): {
  genres: string[];
  vibes: string[];
  decades: string[];
  formats: string[];
} {
  const genreSet = new Set<string>();
  const vibeSet = new Set<string>();
  const decadeSet = new Set<string>();
  const formatSet = new Set<string>();

  for (const movie of movies) {
    for (const g of movie.genres) {
      if (g.trim()) genreSet.add(g.trim());
    }
    for (const v of movie.vibes) {
      if (v.trim()) vibeSet.add(v.trim());
    }
    if (movie.year > 0) {
      decadeSet.add(getDecadeLabel(movie.year));
    }
    if (movie.format) {
      formatSet.add(movie.format);
    }
  }

  return {
    genres: Array.from(genreSet).sort((a, b) => a.localeCompare(b)),
    vibes: Array.from(vibeSet).sort((a, b) => a.localeCompare(b)),
    decades: Array.from(decadeSet).sort((a, b) => b.localeCompare(a)),
    formats: Array.from(formatSet).sort((a, b) => a.localeCompare(b)),
  };
}

export function matchesFilter(movie: Movie, filter: ShelfFilter): boolean {
  const q = filter.query.trim().toLowerCase();
  if (q) {
    const haystack = [
      movie.title,
      movie.director,
      String(movie.year),
      movie.synopsis,
      movie.notes ?? '',
      ...movie.genres,
      ...movie.vibes,
    ]
      .join(' ')
      .toLowerCase();
    if (!haystack.includes(q)) {
      return false;
    }
  }

  if (filter.genre !== 'All') {
    const target = filter.genre.toLowerCase();
    if (!movie.genres.some((g) => g.toLowerCase() === target)) {
      return false;
    }
  }

  if (filter.vibe !== 'All') {
    const target = filter.vibe.toLowerCase();
    if (!movie.vibes.some((v) => v.toLowerCase() === target)) {
      return false;
    }
  }

  if (filter.decade !== 'All') {
    if (getDecadeLabel(movie.year) !== filter.decade) {
      return false;
    }
  }

  if (filter.format !== 'All') {
    if (movie.format !== filter.format) {
      return false;
    }
  }

  if (filter.watched === 'watched' && !movie.watched) return false;
  if (filter.watched === 'unwatched' && movie.watched) return false;

  return true;
}

export function sortMovies(movies: Movie[], sortBy: ShelfFilter['sortBy']): Movie[] {
  const copy = [...movies];
  switch (sortBy) {
    case 'title':
      return copy.sort((a, b) => a.title.localeCompare(b.title));
    case 'title-desc':
      return copy.sort((a, b) => b.title.localeCompare(a.title));
    case 'year-desc':
      return copy.sort((a, b) => b.year - a.year || a.title.localeCompare(b.title));
    case 'year-asc':
      return copy.sort((a, b) => a.year - b.year || a.title.localeCompare(b.title));
    case 'rating-desc':
      return copy.sort(
        (a, b) => (b.userScore ?? 0) - (a.userScore ?? 0) || a.title.localeCompare(b.title)
      );
    case 'runtime-asc':
      return copy.sort((a, b) => a.runtimeMin - b.runtimeMin || a.title.localeCompare(b.title));
    case 'genre-asc':
      return copy.sort((a, b) => {
        const ga = a.genres[0] ?? 'Zzz';
        const gb = b.genres[0] ?? 'Zzz';
        return ga.localeCompare(gb) || a.title.localeCompare(b.title);
      });
    case 'unwatched-first':
      return copy.sort(
        (a, b) => Number(a.watched) - Number(b.watched) || a.title.localeCompare(b.title)
      );
    case 'shelf':
    default:
      return copy;
  }
}

export function filterAndSortMovies(movies: Movie[], filter: ShelfFilter): Movie[] {
  const filtered = movies.filter((m) => matchesFilter(m, filter));
  return sortMovies(filtered, filter.sortBy);
}

export function hasActiveFilter(filter: ShelfFilter): boolean {
  return (
    filter.query.trim() !== '' ||
    filter.genre !== 'All' ||
    filter.vibe !== 'All' ||
    filter.decade !== 'All' ||
    filter.format !== 'All' ||
    filter.watched !== 'all'
  );
}

export interface ShelfSlotPosition {
  movieId: string;
  row: number;
  col: number;
  x: number;
  y: number;
  z: number;
}

export interface ShelfDimensions {
  rows: number;
  perRow: number;
  caseThickness: number;
  caseHeight: number;
  caseDepth: number;
  rowSpacing: number;
  shelfWidth: number;
  totalHeight: number;
}

export function computeShelfLayout(
  movies: Movie[],
  perRow = 12
): { slots: ShelfSlotPosition[]; dimensions: ShelfDimensions } {
  const count = Math.max(movies.length, 1);
  const rows = Math.max(3, Math.ceil(count / perRow));
  const caseThickness = 0.092;
  const caseGap = 0.026;
  const pitch = caseThickness + caseGap;
  const caseHeight = 0.72;
  const caseDepth = 0.52;
  const rowSpacing = 0.9;
  const shelfWidth = perRow * pitch + 0.36;
  const totalHeight = rows * rowSpacing + 0.24;

  const topRowY = ((rows - 1) * rowSpacing) / 2;

  const slots: ShelfSlotPosition[] = movies.map((movie, index) => {
    const row = Math.floor(index / perRow);
    const col = index % perRow;
    const itemsInThisRow = Math.min(perRow, movies.length - row * perRow);
    const rowSpanWidth = (itemsInThisRow - 1) * pitch;
    const startX = -rowSpanWidth / 2;
    const x = startX + col * pitch;
    const y = topRowY - row * rowSpacing;
    return {
      movieId: movie.id,
      row,
      col,
      x,
      y,
      z: 0,
    };
  });

  return {
    slots,
    dimensions: {
      rows,
      perRow,
      caseThickness,
      caseHeight,
      caseDepth,
      rowSpacing,
      shelfWidth,
      totalHeight,
    },
  };
}

export interface BookcaseSpec {
  index: number;
  label: string;
  rangeLabel: string;
  movieCount: number;
  centerX: number;
  centerZ: number;
  rotY: number;
  normalX: number;
  normalZ: number;
}

export interface LibraryMovieSlot {
  movieId: string;
  bookcaseIndex: number;
  row: number;
  col: number;
  worldX: number;
  worldY: number;
  worldZ: number;
  rotY: number;
  restRotZ: number;
  normalX: number;
  normalZ: number;
}

export interface LibraryDimensions {
  shelvesPerBookcase: number;
  perShelf: number;
  casesPerBookcase: number;
  caseThickness: number;
  caseHeight: number;
  caseDepth: number;
  rowSpacing: number;
  innerWidth: number;
  outerWidth: number;
  cabinetHeight: number;
  arcRadius: number;
  pivotZ: number;
  floorY: number;
}

function formatTitleBucket(title: string): string {
  const first = title.trim().charAt(0).toUpperCase();
  if (!first) return '#';
  if (/[A-Z]/.test(first)) return first;
  if (/[0-9]/.test(first)) return '0–9';
  return '#';
}

export function buildBookcaseRangeLabel(
  chunk: Movie[],
  sortBy: ShelfFilter['sortBy'],
  bookcaseIndex: number
): string {
  if (chunk.length === 0) return `Bay ${bookcaseIndex + 1}`;
  const first = chunk[0];
  const last = chunk[chunk.length - 1];

  switch (sortBy) {
    case 'title':
    case 'title-desc': {
      const a = formatTitleBucket(first.title);
      const b = formatTitleBucket(last.title);
      return a === b ? a : `${a} – ${b}`;
    }
    case 'year-desc':
    case 'year-asc':
      return first.year === last.year ? `${first.year}` : `${first.year} – ${last.year}`;
    case 'genre-asc': {
      const ga = first.genres[0] ?? 'Mix';
      const gb = last.genres[0] ?? 'Mix';
      return ga === gb ? ga : `${ga} – ${gb}`;
    }
    case 'rating-desc': {
      const ra = first.userScore ? first.userScore.toFixed(1) : '—';
      const rb = last.userScore ? last.userScore.toFixed(1) : '—';
      return `${ra}★ – ${rb}★`;
    }
    case 'runtime-asc':
      return `${first.runtimeMin}m – ${last.runtimeMin}m`;
    case 'unwatched-first': {
      const unseen = chunk.filter((m) => !m.watched).length;
      if (unseen === chunk.length) return 'Unwatched';
      if (unseen === 0) return 'Watched';
      return `${unseen} Unwatched`;
    }
    case 'shelf':
    default:
      return `#${bookcaseIndex * 96 + 1} – #${bookcaseIndex * 96 + chunk.length}`;
  }
}

export function computeLibraryLayout(
  movies: Movie[],
  sortBy: ShelfFilter['sortBy'] = 'title',
  shelvesPerBookcase = 6,
  perShelf = 16
): {
  bookcases: BookcaseSpec[];
  slots: LibraryMovieSlot[];
  dimensions: LibraryDimensions;
} {
  const casesPerBookcase = shelvesPerBookcase * perShelf;
  const numBookcases = Math.max(1, Math.ceil(movies.length / casesPerBookcase));

  const caseThickness = 0.088;
  const caseGap = 0.022;
  const pitch = caseThickness + caseGap;
  const caseHeight = 0.64;
  const caseDepth = 0.44;
  const rowSpacing = 0.78;
  const innerWidth = perShelf * pitch + 0.24;
  const sideThickness = 0.085;
  const outerWidth = innerWidth + sideThickness * 2;
  const cabinetHeight = shelvesPerBookcase * rowSpacing + 0.24;
  const floorY = -cabinetHeight / 2 - 0.14;

  // Arrange all bookcases in a gentle concave cozy alcove facing inward toward the reading rug
  const pivotZ = 5.4;
  const stepAngle = numBookcases <= 5 ? 0.26 : Math.min(0.245, (Math.PI * 0.76) / (numBookcases - 1));
  const arcRadius =
    numBookcases === 1
      ? 9.2
      : Math.max(7.6, (outerWidth + 0.28) / (2 * Math.sin(stepAngle / 2)));

  const bookcases: BookcaseSpec[] = [];
  const slots: LibraryMovieSlot[] = [];
  const topRowY = ((shelvesPerBookcase - 1) * rowSpacing) / 2;

  for (let b = 0; b < numBookcases; b++) {
    const angle =
      numBookcases === 1 ? 0 : (b - (numBookcases - 1) / 2) * stepAngle;
    const centerX = Math.sin(angle) * arcRadius;
    const centerZ = pivotZ - Math.cos(angle) * arcRadius;
    const rotY = -angle;
    const normalX = Math.sin(rotY);
    const normalZ = Math.cos(rotY);

    const chunk = movies.slice(b * casesPerBookcase, (b + 1) * casesPerBookcase);
    bookcases.push({
      index: b,
      label: `Case ${String(b + 1).padStart(2, '0')}`,
      rangeLabel: buildBookcaseRangeLabel(chunk, sortBy, b),
      movieCount: chunk.length,
      centerX,
      centerZ,
      rotY,
      normalX,
      normalZ,
    });

    chunk.forEach((movie, localIdx) => {
      const row = Math.floor(localIdx / perShelf);
      const col = localIdx % perShelf;
      const startX = -((perShelf - 1) * pitch) / 2;
      const localX = startX + col * pitch;
      const localY = topRowY - row * rowSpacing;
      const localZ = 0.04 + (localIdx % 3) * 0.004;

      const worldX = centerX + localX * Math.cos(rotY) + localZ * Math.sin(rotY);
      const worldZ = centerZ - localX * Math.sin(rotY) + localZ * Math.cos(rotY);
      const seedJitter = ((localIdx * 13 + b * 7) % 7) - 3;

      slots.push({
        movieId: movie.id,
        bookcaseIndex: b,
        row,
        col,
        worldX,
        worldY: localY,
        worldZ,
        rotY,
        restRotZ: seedJitter * 0.0035,
        normalX,
        normalZ,
      });
    });
  }

  return {
    bookcases,
    slots,
    dimensions: {
      shelvesPerBookcase,
      perShelf,
      casesPerBookcase,
      caseThickness,
      caseHeight,
      caseDepth,
      rowSpacing,
      innerWidth,
      outerWidth,
      cabinetHeight,
      arcRadius,
      pivotZ,
      floorY,
    },
  };
}
