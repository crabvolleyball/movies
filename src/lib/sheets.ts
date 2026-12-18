import type { Movie } from '../types/movie';

export const SHEET_HEADERS = [
  'Title',
  'Year',
  'Director',
  'Genres',
  'Vibes',
  'Runtime (min)',
  'Rating',
  'Format',
  'Watched',
  'Score',
  'Shelf Location',
  'Cover URL',
  'Synopsis',
  'Notes',
  'Added At',
] as const;

const SPINE_PALETTE = [
  { spine: '#1E293B', accent: '#E08E36' },
  { spine: '#2D1B1E', accent: '#D95D39' },
  { spine: '#1A2B26', accent: '#5FA88E' },
  { spine: '#241E30', accent: '#A688FA' },
  { spine: '#2B2318', accent: '#EAB308' },
  { spine: '#1F2421', accent: '#94A3B8' },
  { spine: '#331E18', accent: '#F97316' },
  { spine: '#18242E', accent: '#60A5FA' },
];

export function pickPaletteForTitle(title: string): { spineColor: string; accentColor: string } {
  let hash = 0;
  for (let i = 0; i < title.length; i++) {
    hash = (hash * 31 + title.charCodeAt(i)) >>> 0;
  }
  const pair = SPINE_PALETTE[hash % SPINE_PALETTE.length];
  return { spineColor: pair.spine, accentColor: pair.accent };
}

export function extractSpreadsheetId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const urlMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (urlMatch?.[1]) return urlMatch[1];

  // Raw ID fallback
  if (/^[a-zA-Z0-9-_]{20,}$/.test(trimmed)) {
    return trimmed;
  }

  return null;
}

export function extractGid(input: string): string | null {
  const gidMatch = input.match(/[?&#]gid=(\d+)/);
  return gidMatch?.[1] ?? null;
}

export function parseDelimitedText(text: string): string[][] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = '';
  let inQuotes = false;

  // Detect delimiter from first line if not quoted commas
  const firstLine = text.split(/\r?\n/)[0] ?? '';
  const tabCount = (firstLine.match(/\t/g) ?? []).length;
  const commaCount = (firstLine.match(/,/g) ?? []).length;
  const delimiter = tabCount > commaCount ? '\t' : ',';

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentCell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentCell += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === delimiter) {
        currentRow.push(currentCell.trim());
        currentCell = '';
      } else if (ch === '\r' && next === '\n') {
        currentRow.push(currentCell.trim());
        rows.push(currentRow);
        currentRow = [];
        currentCell = '';
        i++;
      } else if (ch === '\n' || ch === '\r') {
        currentRow.push(currentCell.trim());
        rows.push(currentRow);
        currentRow = [];
        currentCell = '';
      } else {
        currentCell += ch;
      }
    }
  }

  if (currentCell.length > 0 || currentRow.length > 0) {
    currentRow.push(currentCell.trim());
    rows.push(currentRow);
  }

  return rows.filter((r) => r.some((cell) => cell.length > 0));
}

function splitList(val: string | undefined): string[] {
  if (!val) return [];
  return val
    .split(/[,;/|]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function titleCaseTag(raw: string): string {
  const lower = raw.trim().toLowerCase();
  if (!lower) return '';
  if (lower === 'sci-fi' || lower === 'scifi' || lower === 'science fiction') return 'Sci-Fi';
  if (lower === 'rom-com' || lower === 'romcom') return 'Rom-Com';
  if (lower === 'tv') return 'TV';
  if (lower === 'lgbtq' || lower === 'lgbtq+') return 'LGBTQ+';
  return lower.replace(/(^|[\s-])([a-z])/g, (_m, sep: string, ch: string) => `${sep}${ch.toUpperCase()}`);
}

export function parseRuntimeMinutes(val: string | undefined): number | undefined {
  if (!val) return undefined;
  const trimmed = val.trim().toLowerCase();
  if (!trimmed) return undefined;

  // Handle "1h 28m / 1h 25m" by taking first duration segment
  const primary = trimmed.split('/')[0].trim();

  const hoursMatch = primary.match(/(\d+(?:\.\d+)?)\s*h(?:ours?|r)?/);
  const minsMatch = primary.match(/(\d+)\s*m(?:ins?|inutes?)?/);

  if (hoursMatch || minsMatch) {
    const hours = hoursMatch ? parseFloat(hoursMatch[1]) : 0;
    const mins = minsMatch ? parseInt(minsMatch[1], 10) : 0;
    const total = Math.round(hours * 60 + mins);
    return total > 0 ? total : undefined;
  }

  const plain = parseInt(primary, 10);
  return Number.isFinite(plain) && plain > 0 ? plain : undefined;
}

function parseBool(val: string | undefined): boolean {
  if (!val) return false;
  const norm = val.trim().toLowerCase();
  return norm === 'true' || norm === 'yes' || norm === '1' || norm === 'y' || norm === 'watched';
}

function normalizeFormat(val: string | undefined): Movie['format'] {
  if (!val) return 'DVD';
  const norm = val.trim().toLowerCase();
  if (norm.includes('4k') || norm.includes('uhd')) return '4K UHD';
  if (norm.includes('criterion')) return 'Criterion';
  if (norm.includes('blu')) return 'Blu-ray';
  return 'DVD';
}

function normalizeHeader(h: string): string {
  return h.toLowerCase().replace(/[^a-z0-9]/g, '');
}

const TITLE_HEADER_ALIASES = ['movietitle', 'title', 'movie', 'film', 'name'];

export function rowsToMovies(rows: string[][]): Movie[] {
  if (rows.length === 0) return [];

  // Scan the first few rows for the real header row (handles banner rows like "Movie collection,,,,,,,,,,")
  let headerRowIndex = -1;
  let titleCol = -1;
  const scanLimit = Math.min(rows.length, 5);
  for (let r = 0; r < scanLimit; r++) {
    const normalized = rows[r].map(normalizeHeader);
    for (const alias of TITLE_HEADER_ALIASES) {
      const idx = normalized.findIndex((h) => h === alias || (h.includes(alias) && normalized.filter(Boolean).length >= 2));
      if (idx !== -1) {
        headerRowIndex = r;
        titleCol = idx;
        break;
      }
    }
    if (headerRowIndex !== -1) break;
  }

  const hasHeader = headerRowIndex !== -1 && titleCol !== -1;
  const headerRow = hasHeader ? rows[headerRowIndex].map(normalizeHeader) : [];

  const findCol = (aliases: string[], exclude?: string[]): number => {
    for (const alias of aliases) {
      const idx = headerRow.findIndex((h) => h === alias);
      if (idx !== -1) return idx;
    }
    for (const alias of aliases) {
      const idx = headerRow.findIndex(
        (h) => h.includes(alias) && !(exclude && exclude.some((ex) => h.includes(ex)))
      );
      if (idx !== -1) return idx;
    }
    return -1;
  };

  const dataRows = hasHeader ? rows.slice(headerRowIndex + 1) : rows;
  const tIdx = hasHeader ? titleCol : 0;

  const yearCol = hasHeader ? findCol(['year', 'releaseyear', 'released']) : 1;
  const dirCol = hasHeader ? findCol(['director', 'directedby', 'filmmaker']) : 2;
  const genreCol = hasHeader ? findCol(['genre', 'genres', 'category']) : 3;
  const vibeCol = hasHeader ? findCol(['vibe', 'vibes', 'mood', 'moods', 'tags']) : 4;
  const runtimeCol = hasHeader ? findCol(['runtime', 'runtimemin', 'duration', 'length', 'minutes']) : 5;
  const ratingCol = hasHeader ? findCol(['rating', 'mpaa', 'certification']) : 6;
  const formatCol = hasHeader ? findCol(['format', 'edition', 'media', 'disc']) : 7;
  const watchedCol = hasHeader ? findCol(['seen', 'watched', 'status'], ['lastwatched']) : 8;
  const scoreCol = hasHeader ? findCol(['score', 'userscore', 'avgrtgletterboxd', 'letterboxd', 'stars', 'myrating']) : 9;
  const shelfCol = hasHeader ? findCol(['shelflocation', 'shelf', 'location', 'row']) : 10;
  const coverCol = hasHeader ? findCol(['coverurl', 'cover', 'poster', 'posterurl', 'image', 'artwork']) : 11;
  const synopsisCol = hasHeader ? findCol(['synopsis', 'description', 'plot', 'summary']) : 12;
  const notesCol = hasHeader ? findCol(['notes', 'comment', 'comments']) : 13;
  const addedCol = hasHeader ? findCol(['addedat', 'added', 'dateadded']) : 14;

  const movies: Movie[] = [];

  for (let i = 0; i < dataRows.length; i++) {
    const row = dataRows[i];
    const title = row[tIdx]?.trim();
    if (!title) continue;

    const yearRaw = yearCol >= 0 ? parseInt(row[yearCol] ?? '', 10) : NaN;
    const year = Number.isFinite(yearRaw) && yearRaw > 1880 ? yearRaw : 2000;
    const parsedRuntime = runtimeCol >= 0 ? parseRuntimeMinutes(row[runtimeCol]) : undefined;
    const runtimeMin = parsedRuntime ?? 105;
    const scoreRaw = scoreCol >= 0 ? parseFloat(row[scoreCol] ?? '') : NaN;
    const userScore = Number.isFinite(scoreRaw) && scoreRaw > 0 ? scoreRaw : undefined;

    const genres = (genreCol >= 0 ? splitList(row[genreCol]) : [])
      .map(titleCaseTag)
      .filter(Boolean);
    const vibes = (vibeCol >= 0 ? splitList(row[vibeCol]) : [])
      .map(titleCaseTag)
      .filter(Boolean);
    const palette = pickPaletteForTitle(title);

    movies.push({
      id: `sheet-${i}-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 28)}`,
      title,
      year,
      director: (dirCol >= 0 ? row[dirCol] : '') || 'Unknown Director',
      genres: genres.length > 0 ? genres : ['Drama'],
      vibes: vibes.length > 0 ? vibes : ['Weekend Pick'],
      runtimeMin,
      rating: (ratingCol >= 0 ? row[ratingCol] : '') || 'NR',
      userScore,
      format: normalizeFormat(formatCol >= 0 ? row[formatCol] : undefined),
      synopsis:
        (synopsisCol >= 0 ? row[synopsisCol] : '') ||
        `From your personal media collection (${year}).`,
      coverUrl: coverCol >= 0 && row[coverCol]?.startsWith('http') ? row[coverCol] : undefined,
      spineColor: palette.spineColor,
      accentColor: palette.accentColor,
      watched: watchedCol >= 0 ? parseBool(row[watchedCol]) : false,
      notes: notesCol >= 0 && row[notesCol]?.trim() ? row[notesCol].trim() : undefined,
      shelfLocation: shelfCol >= 0 && row[shelfCol]?.trim() ? row[shelfCol].trim() : undefined,
      addedAt: (addedCol >= 0 ? row[addedCol] : '') || new Date().toISOString().slice(0, 10),
    });
  }

  return movies;
}

export function movieToSheetRow(movie: Movie): string[] {
  return [
    movie.title,
    String(movie.year),
    movie.director,
    movie.genres.join(', '),
    movie.vibes.join(', '),
    String(movie.runtimeMin),
    movie.rating,
    movie.format,
    movie.watched ? 'Yes' : 'No',
    movie.userScore !== undefined ? String(movie.userScore) : '',
    movie.shelfLocation ?? '',
    movie.coverUrl ?? '',
    movie.synopsis,
    movie.notes ?? '',
    movie.addedAt,
  ];
}

export function moviesToCsv(movies: Movie[]): string {
  const escape = (cell: string) => {
    if (/[",\n\r]/.test(cell)) {
      return `"${cell.replace(/"/g, '""')}"`;
    }
    return cell;
  };
  const lines = [
    SHEET_HEADERS.map(escape).join(','),
    ...movies.map((m) => movieToSheetRow(m).map(escape).join(',')),
  ];
  return lines.join('\n');
}

export async function fetchSpreadsheetMetadata(
  spreadsheetId: string,
  accessToken: string
): Promise<{ title: string; sheetNames: string[] }> {
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}?fields=properties.title,sheets.properties.title`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Sheets API error (${res.status}): ${errText}`);
  }
  const data = await res.json();
  const title = data.properties?.title || 'Movie Collection';
  const sheetNames: string[] = (data.sheets ?? [])
    .map((s: { properties?: { title?: string } }) => s.properties?.title)
    .filter(Boolean);
  return { title, sheetNames };
}

export async function readSheetRows(
  spreadsheetId: string,
  sheetName: string,
  accessToken: string
): Promise<string[][]> {
  const range = encodeURIComponent(`'${sheetName.replace(/'/g, "''")}'!A1:Z1000`);
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}/values/${range}`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to read sheet (${res.status}): ${errText}`);
  }
  const data = await res.json();
  return (data.values as string[][]) ?? [];
}

export async function appendMovieToSheet(
  spreadsheetId: string,
  sheetName: string,
  movie: Movie,
  accessToken: string
): Promise<void> {
  const range = encodeURIComponent(`'${sheetName.replace(/'/g, "''")}'!A1`);
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}/values/${range}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        values: [movieToSheetRow(movie)],
      }),
    }
  );
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to append row (${res.status}): ${errText}`);
  }
}

export async function createMovieSpreadsheet(
  title: string,
  initialMovies: Movie[],
  accessToken: string
): Promise<{ spreadsheetId: string; spreadsheetTitle: string; sheetName: string }> {
  const sheetName = 'Collection';
  const createRes = await fetch('https://sheets.googleapis.com/v4/spreadsheets', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      properties: { title },
      sheets: [{ properties: { title: sheetName } }],
    }),
  });
  if (!createRes.ok) {
    const errText = await createRes.text();
    throw new Error(`Failed to create spreadsheet (${createRes.status}): ${errText}`);
  }
  const created = await createRes.json();
  const spreadsheetId = created.spreadsheetId as string;

  const rows = [
    Array.from(SHEET_HEADERS),
    ...initialMovies.map(movieToSheetRow),
  ];

  const writeRange = encodeURIComponent(`'${sheetName}'!A1`);
  const writeRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}/values/${writeRange}?valueInputOption=USER_ENTERED`,
    {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ values: rows }),
    }
  );

  if (!writeRes.ok) {
    const errText = await writeRes.text();
    throw new Error(`Created sheet but failed to populate headers (${writeRes.status}): ${errText}`);
  }

  return {
    spreadsheetId,
    spreadsheetTitle: title,
    sheetName,
  };
}
