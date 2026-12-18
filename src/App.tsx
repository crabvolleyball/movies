import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Eye,
  Film,
  List,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { STARTER_MOVIES } from './data/starterMovies';
import {
  DEFAULT_FILTER,
  SORT_OPTIONS,
  extractFacets,
  filterAndSortMovies,
  hasActiveFilter,
  sortMovies,
  type BookcaseSpec,
} from './lib/collection';
import {
  getCachedAccessToken,
  initGoogleAuth,
  signInWithGoogleSheets,
  signOutGoogle,
} from './lib/googleAuth';
import {
  appendMovieToSheet,
  parseDelimitedText,
  rowsToMovies,
} from './lib/sheets';
import {
  INITIAL_SESSION_LOG,
  appendLogEntry,
  type ActivityCategory,
  type ActivityLogEntry,
} from './lib/activityLog';
import type {
  AppMode,
  CameraPreset,
  Movie,
  SheetConnection,
  ShelfFilter,
} from './types/movie';
import { Shelf3DCanvas } from './components/Shelf3DCanvas';
import { MovieCoverArt } from './components/MovieCoverArt';
import { RouletteView } from './components/RouletteView';
import { BracketView } from './components/BracketView';
import { AddMovieModal } from './components/AddMovieModal';
import { SheetsSyncModal } from './components/SheetsSyncModal';
import { PromptDocModal } from './components/PromptDocModal';
import { MovieDetailModal } from './components/MovieDetailModal';

const STORAGE_MOVIES_KEY = 'shelfcut_movies_v2';
const STORAGE_SHEET_KEY = 'shelfcut_sheet_meta_v1';
const STORAGE_LOG_KEY = 'shelfcut_activity_log_v1';
const CASES_PER_BOOKCASE = 96;

function loadStoredActivityLog(): ActivityLogEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_LOG_KEY);
    if (!raw) return INITIAL_SESSION_LOG;
    const parsed = JSON.parse(raw) as ActivityLogEntry[];
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : INITIAL_SESSION_LOG;
  } catch {
    return INITIAL_SESSION_LOG;
  }
}

function loadStoredMovies(): Movie[] {
  try {
    const raw = localStorage.getItem(STORAGE_MOVIES_KEY);
    if (!raw) return STARTER_MOVIES;
    const parsed = JSON.parse(raw) as Movie[];
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : STARTER_MOVIES;
  } catch {
    return STARTER_MOVIES;
  }
}

function loadStoredSheetMeta(): SheetConnection | null {
  try {
    const raw = localStorage.getItem(STORAGE_SHEET_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as SheetConnection;
  } catch {
    return null;
  }
}

export default function App() {
  const [movies, setMovies] = useState<Movie[]>(loadStoredMovies);
  const [mode, setMode] = useState<AppMode>('shelf');
  const [filter, setFilter] = useState<ShelfFilter>(DEFAULT_FILTER);

  // 3D shelf inspection state
  const [hoveredMovie, setHoveredMovie] = useState<Movie | null>(null);
  const [selectedMovie, setSelectedMovie] = useState<Movie | null>(null);
  const [detailModalMovie, setDetailModalMovie] = useState<Movie | null>(null);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('overview');
  const [presetVersion, setPresetVersion] = useState(0);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [showFiltersPanel, setShowFiltersPanel] = useState(false);
  const [showListStrip, setShowListStrip] = useState(false);
  const [shelfMatchesOnly, setShelfMatchesOnly] = useState(false);
  const [focusedBookcaseIndex, setFocusedBookcaseIndex] = useState<number | null>(null);
  const [bookcaseSpecs, setBookcaseSpecs] = useState<BookcaseSpec[]>([]);
  const [indexRenderLimit, setIndexRenderLimit] = useState(48);

  // Modals
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isSheetsOpen, setIsSheetsOpen] = useState(false);
  const [isPromptDocOpen, setIsPromptDocOpen] = useState(false);

  // Google Sheets OAuth state (token in memory only)
  const [user, setUser] = useState<User | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [sheetConnection, setSheetConnection] = useState<SheetConnection | null>(
    loadStoredSheetMeta
  );
  const [activityLog, setActivityLog] = useState<ActivityLogEntry[]>(loadStoredActivityLog);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Pending Google Sheet append confirmation
  const [pendingAppendMovie, setPendingAppendMovie] = useState<Movie | null>(null);

  const logEvent = useCallback((category: ActivityCategory, summary: string) => {
    setActivityLog((prev) => appendLogEntry(prev, category, summary));
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_MOVIES_KEY, JSON.stringify(movies));
    } catch {
      // Ignore storage quota errors
    }
  }, [movies]);

  useEffect(() => {
    try {
      if (sheetConnection) {
        localStorage.setItem(STORAGE_SHEET_KEY, JSON.stringify(sheetConnection));
      } else {
        localStorage.removeItem(STORAGE_SHEET_KEY);
      }
    } catch {
      // Ignore storage errors
    }
  }, [sheetConnection]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_LOG_KEY, JSON.stringify(activityLog));
    } catch {
      // Ignore storage errors
    }
  }, [activityLog]);

  // Bootstrap from ?sheet=SPREADSHEET_ID or bundled public/collection.json for GitHub Pages (Mobile & PC)
  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams(window.location.search);
    const sheetParam = params.get('sheet')?.trim();
    const gidParam = params.get('gid')?.trim() || '0';

    let savedSheet: { id?: string; gid?: string } | null = null;
    try {
      const raw = localStorage.getItem('shelfcut_public_sheet_v1');
      if (raw) savedSheet = JSON.parse(raw) as { id?: string; gid?: string };
    } catch {
      savedSheet = null;
    }

    const remoteSheetId =
      sheetParam && /^[a-zA-Z0-9-_]{20,}$/.test(sheetParam)
        ? sheetParam
        : savedSheet?.id && /^[a-zA-Z0-9-_]{20,}$/.test(savedSheet.id)
        ? savedSheet.id
        : null;
    const remoteGid = sheetParam ? gidParam : savedSheet?.gid || '0';

    async function bootstrapRemoteOrBundled() {
      if (remoteSheetId) {
        try {
          let csvText = '';
          try {
            const res = await fetch(
              `/api/sheet-csv?id=${encodeURIComponent(remoteSheetId)}&gid=${encodeURIComponent(remoteGid)}`
            );
            if (res.ok && (res.headers.get('content-type') || '').includes('text/csv')) {
              csvText = await res.text();
            }
          } catch {
            // Static hosting fallback
          }
          if (!csvText) {
            const direct = await fetch(
              `https://docs.google.com/spreadsheets/d/${encodeURIComponent(
                remoteSheetId
              )}/gviz/tq?tqx=out:csv&gid=${encodeURIComponent(remoteGid)}`
            );
            if (direct.ok) csvText = await direct.text();
          }
          if (!cancelled && csvText && !csvText.trim().startsWith('<!DOCTYPE')) {
            const imported = rowsToMovies(parseDelimitedText(csvText));
            if (imported.length > 0) {
              setMovies((prev) => {
                const importedTitles = new Set(
                  imported.map((m) => `${m.title.toLowerCase()}-${m.year}`)
                );
                const localCustom = prev.filter(
                  (m) =>
                    m.id.startsWith('movie-') &&
                    !importedTitles.has(`${m.title.toLowerCase()}-${m.year}`)
                );
                return [...localCustom, ...imported];
              });
              setActivityLog((prev) =>
                appendLogEntry(
                  prev,
                  'sheet',
                  `Synced ${imported.length} films from Google Sheet (${remoteSheetId}).`
                )
              );
              return;
            }
          }
        } catch {
          // Fall back cleanly to local/bundled collection
        }
      }

      // Only load bundled public/collection.json on fresh devices with no customized localStorage yet
      if (!localStorage.getItem(STORAGE_MOVIES_KEY)) {
        try {
          const res = await fetch('./collection.json');
          if (!res.ok) return;
          const data = (await res.json()) as Movie[];
          if (!cancelled && Array.isArray(data) && data.length > 0) {
            setMovies(data);
            setActivityLog((prev) =>
              appendLogEntry(prev, 'shelf', `Loaded ${data.length} bundled films from collection.json.`)
            );
          }
        } catch {
          // Keep default starter library
        }
      }
    }

    bootstrapRemoteOrBundled();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const unsubscribe = initGoogleAuth(
      (signedInUser, token) => {
        setUser(signedInUser);
        setAccessToken(token);
      },
      (maybeUser) => {
        setUser(maybeUser);
        setAccessToken(null);
      }
    );
    return unsubscribe;
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((prev) => !prev);
      } else if (e.key === 'Escape') {
        if (selectedMovie) {
          setSelectedMovie(null);
        } else {
          setFocusedBookcaseIndex(null);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedMovie]);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((cur) => (cur === msg ? null : cur));
    }, 3200);
  }, []);

  const facets = useMemo(() => extractFacets(movies), [movies]);
  const sortedAllMovies = useMemo(
    () => sortMovies(movies, filter.sortBy),
    [movies, filter.sortBy]
  );
  const filteredMovies = useMemo(() => filterAndSortMovies(movies, filter), [movies, filter]);
  const isFiltered = useMemo(() => hasActiveFilter(filter), [filter]);

  const shelfDisplayMovies = useMemo(
    () => (shelfMatchesOnly && isFiltered ? filteredMovies : sortedAllMovies),
    [shelfMatchesOnly, isFiltered, filteredMovies, sortedAllMovies]
  );

  const matchingIds = useMemo(
    () => new Set(filteredMovies.map((m) => m.id)),
    [filteredMovies]
  );

  const totalBays = Math.max(1, Math.ceil(shelfDisplayMovies.length / CASES_PER_BOOKCASE));
  const clampedFocusedBookcase =
    focusedBookcaseIndex !== null && focusedBookcaseIndex < totalBays
      ? focusedBookcaseIndex
      : focusedBookcaseIndex !== null
      ? totalBays - 1
      : null;

  useEffect(() => {
    setIndexRenderLimit(48);
  }, [filter, shelfMatchesOnly]);

  const activeInspectMovie = selectedMovie ?? hoveredMovie;

  const focusMovieBay = useCallback(
    (movie: Movie | null) => {
      if (!movie) return;
      const idx = shelfDisplayMovies.findIndex((m) => m.id === movie.id);
      if (idx >= 0) {
        setFocusedBookcaseIndex(Math.floor(idx / CASES_PER_BOOKCASE));
        setCameraPreset('overview');
        setPresetVersion((v) => v + 1);
      } else if (shelfMatchesOnly) {
        setShelfMatchesOnly(false);
        const fullIdx = sortedAllMovies.findIndex((m) => m.id === movie.id);
        if (fullIdx >= 0) {
          setFocusedBookcaseIndex(Math.floor(fullIdx / CASES_PER_BOOKCASE));
          setCameraPreset('overview');
          setPresetVersion((v) => v + 1);
        }
      }
    },
    [shelfDisplayMovies, shelfMatchesOnly, sortedAllMovies]
  );

  const handleSignIn = async () => {
    setIsSigningIn(true);
    setAuthNotice(null);
    try {
      const res = await signInWithGoogleSheets();
      setUser(res.user);
      setAccessToken(res.accessToken);
    } catch {
      setAuthNotice('Sign-in was cancelled or blocked. Allow pop-ups and try again.');
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await signOutGoogle();
    setUser(null);
    setAccessToken(null);
  };

  const handleAddMovie = async (newMovie: Movie, alsoSyncToSheet: boolean) => {
    const nextList = [newMovie, ...movies];
    setMovies(nextList);
    setSelectedMovie(newMovie);
    const nextSorted = sortMovies(nextList, filter.sortBy);
    const idx = nextSorted.findIndex((m) => m.id === newMovie.id);
    setFocusedBookcaseIndex(idx >= 0 ? Math.floor(idx / CASES_PER_BOOKCASE) : 0);
    setCameraPreset('overview');
    setPresetVersion((v) => v + 1);
    setMode('shelf');
    logEvent('shelf', `Added "${newMovie.title}" (${newMovie.year}) [${newMovie.format}] to shelf.`);

    if (alsoSyncToSheet && sheetConnection && getCachedAccessToken()) {
      setPendingAppendMovie(newMovie);
    } else {
      showToast(`Added "${newMovie.title}" to your shelf.`);
    }
  };

  const handleConfirmAppendToSheet = async () => {
    const movie = pendingAppendMovie;
    setPendingAppendMovie(null);
    const token = getCachedAccessToken();
    if (!movie || !sheetConnection || !token) return;

    try {
      await appendMovieToSheet(
        sheetConnection.spreadsheetId,
        sheetConnection.sheetName,
        movie,
        token
      );
      setSheetConnection((prev) =>
        prev
          ? {
              ...prev,
              rowCount: prev.rowCount + 1,
              lastSyncedAt: new Date().toISOString(),
            }
          : prev
      );
      logEvent(
        'sheet',
        `Appended "${movie.title}" (${movie.year}) to Google Sheet "${sheetConnection.spreadsheetTitle}".`
      );
      showToast(`Added "${movie.title}" and synced row to Google Sheets.`);
    } catch (err) {
      showToast(
        err instanceof Error
          ? `Saved locally, but Sheet sync failed: ${err.message}`
          : 'Saved locally, Sheet sync failed.'
      );
    }
  };

  const handleToggleWatched = (movieId: string) => {
    const target = movies.find((m) => m.id === movieId);
    if (target) {
      logEvent(
        'shelf',
        `Marked "${target.title}" as ${target.watched ? 'unwatched' : 'watched'}.`
      );
    }
    setMovies((prev) =>
      prev.map((m) => (m.id === movieId ? { ...m, watched: !m.watched } : m))
    );
    setSelectedMovie((cur) =>
      cur && cur.id === movieId ? { ...cur, watched: !cur.watched } : cur
    );
    setDetailModalMovie((cur) =>
      cur && cur.id === movieId ? { ...cur, watched: !cur.watched } : cur
    );
  };

  const handleDeleteMovie = (movieId: string) => {
    const target = movies.find((m) => m.id === movieId);
    if (target) {
      logEvent('shelf', `Removed "${target.title}" from shelf.`);
    }
    setMovies((prev) => prev.filter((m) => m.id !== movieId));
    if (selectedMovie?.id === movieId) setSelectedMovie(null);
    if (hoveredMovie?.id === movieId) setHoveredMovie(null);
  };

  const handleInspectOnShelf = (movie: Movie) => {
    setMode('shelf');
    focusMovieBay(movie);
    setSelectedMovie(movie);
    setCameraPreset('browse');
    setPresetVersion((v) => v + 1);
  };

  const handleMergeMovies = (incoming: Movie[]) => {
    setMovies((prev) => {
      const existingTitles = new Set(prev.map((m) => `${m.title.toLowerCase()}-${m.year}`));
      const uniqueNew = incoming.filter(
        (m) => !existingTitles.has(`${m.title.toLowerCase()}-${m.year}`)
      );
      return [...uniqueNew, ...prev];
    });
  };

  return (
    <div className="flex h-screen w-full flex-col overflow-hidden bg-[#11100F] text-[#F5F2EB]">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="z-30 flex flex-wrap sm:flex-nowrap min-h-16 sm:h-16 shrink-0 items-center justify-between gap-x-3 gap-y-1.5 sm:gap-8 border-b border-[#302B27] bg-[#141210] px-3.5 py-2 sm:py-0 sm:px-6">
        <button
          type="button"
          onClick={() => setMode('shelf')}
          className="font-display text-lg sm:text-xl font-bold tracking-tight text-[#F5F2EB] whitespace-nowrap shrink-0 text-left"
        >
          ShelfCut
        </button>

        <nav
          aria-label="Primary"
          className="order-3 w-full sm:order-none sm:w-auto flex items-center justify-between sm:justify-start gap-2 sm:gap-6 text-[11px] sm:text-sm font-medium border-t border-[#26221F] pt-1.5 sm:border-t-0 sm:pt-0"
        >
          <button
            type="button"
            onClick={() => setMode('shelf')}
            className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
              mode === 'shelf'
                ? 'border-[#E08E36] text-[#F5F2EB]'
                : 'border-transparent text-[#A8A095] hover:text-[#F5F2EB]'
            }`}
          >
            3D Shelf
          </button>
          <button
            type="button"
            onClick={() => setMode('roulette')}
            className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
              mode === 'roulette'
                ? 'border-[#E08E36] text-[#F5F2EB]'
                : 'border-transparent text-[#A8A095] hover:text-[#F5F2EB]'
            }`}
          >
            Roulette
          </button>
          <button
            type="button"
            onClick={() => setMode('bracket')}
            className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
              mode === 'bracket'
                ? 'border-[#E08E36] text-[#F5F2EB]'
                : 'border-transparent text-[#A8A095] hover:text-[#F5F2EB]'
            }`}
          >
            Bracket
          </button>
          <button
            type="button"
            onClick={() => setIsSheetsOpen(true)}
            className="py-1 border-b-2 border-transparent text-[#A8A095] hover:text-[#F5F2EB] transition-colors whitespace-nowrap shrink-0"
          >
            Google Sheets
          </button>
          <button
            type="button"
            onClick={() => setIsPromptDocOpen(true)}
            className="py-1 border-b-2 border-transparent text-[#A8A095] hover:text-[#F5F2EB] transition-colors whitespace-nowrap shrink-0"
          >
            Prompt Doc
          </button>
        </nav>

        <div className="shrink-0">
          <button
            type="button"
            onClick={() => setIsAddOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#E08E36] px-3 sm:px-4 py-1.5 sm:py-2 text-xs font-semibold text-[#11100F] hover:bg-[#EA9E4A] transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Add Movie
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main
        className="relative flex-1 overflow-hidden"
        data-app-mode={mode}
        data-movie-count={movies.length}
        data-filtered-count={filteredMovies.length}
        data-focused-bookcase={clampedFocusedBookcase !== null ? clampedFocusedBookcase + 1 : 'room'}
        data-total-bookcases={totalBays}
        data-sort-by={filter.sortBy}
        data-active-movie={activeInspectMovie?.title ?? ''}
      >
        {mode === 'shelf' && (
          <div className="relative h-full w-full">
            <Shelf3DCanvas
              movies={shelfDisplayMovies}
              allMovies={movies}
              sortBy={filter.sortBy}
              matchingIds={matchingIds}
              selectedMovieId={selectedMovie?.id ?? null}
              hoveredMovieId={hoveredMovie?.id ?? null}
              focusedBookcaseIndex={clampedFocusedBookcase}
              cameraPreset={cameraPreset}
              presetVersion={presetVersion}
              onHoverMovie={setHoveredMovie}
              onSelectMovie={(movie, bookcaseIdx) => {
                setSelectedMovie(movie);
                if (movie && bookcaseIdx !== null) {
                  setFocusedBookcaseIndex(bookcaseIdx);
                  setCameraPreset('overview');
                  setPresetVersion((v) => v + 1);
                }
              }}
              onSelectBookcase={(bookcaseIdx) => {
                setSelectedMovie(null);
                setFocusedBookcaseIndex(bookcaseIdx);
                setCameraPreset('overview');
                setPresetVersion((v) => v + 1);
              }}
              onBookcasesChanged={setBookcaseSpecs}
            />

            {/* Minimal Top-Left Collection Readout */}
            <div className="pointer-events-none absolute left-3 sm:left-5 top-2.5 sm:top-4 z-10 flex flex-wrap items-center gap-2 rounded-md border border-[#302B27]/80 bg-[#141210]/88 px-2.5 py-1 text-[11px] sm:text-xs text-[#A8A095]">
              <span className="font-mono tabular-nums text-[#F5F2EB]">
                {filteredMovies.length} / {movies.length} films
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {totalBays} {totalBays === 1 ? 'bookcase' : 'bookcases'}
              </span>
              {clampedFocusedBookcase !== null && bookcaseSpecs[clampedFocusedBookcase] && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono text-[#E08E36] tabular-nums">
                    {bookcaseSpecs[clampedFocusedBookcase].label} (
                    {bookcaseSpecs[clampedFocusedBookcase].rangeLabel})
                  </span>
                </>
              )}
              {sheetConnection && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="hidden sm:inline">Sheet: {sheetConnection.spreadsheetTitle}</span>
                </>
              )}
            </div>

            {/* Collapsible Bottom Control Dock (Zero Backdrop Blur over WebGL) */}
            <div
              className={`absolute bottom-2.5 sm:bottom-4 left-1/2 z-20 w-[min(1140px,96vw)] -translate-x-1/2 transition-transform duration-200 ${
                dockCollapsed ? 'translate-y-[calc(100%-34px)]' : 'translate-y-0'
              }`}
            >
              {/* Dock Collapse Tab */}
              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={() => setDockCollapsed((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-t-lg border border-b-0 border-[#302B27] bg-[#1A1816] px-4 py-1.5 text-[11px] font-medium text-[#A8A095] hover:text-[#F5F2EB]"
                >
                  {dockCollapsed ? (
                    <>
                      <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                      Show Controls
                    </>
                  ) : (
                    <>
                      <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                      Hide Controls
                    </>
                  )}
                </button>
              </div>

              <div className="rounded-xl border border-[#302B27] bg-[#1A1816]/95 p-2.5 sm:p-3.5 shadow-2xl space-y-2 sm:space-y-3">
                {/* Active Hovered / Pulled-Out Movie Readout */}
                {activeInspectMovie ? (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 rounded-lg border border-[#302B27] bg-[#11100F] px-3 sm:px-3.5 py-2.5">
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <MovieCoverArt
                        movie={activeInspectMovie}
                        compact
                        className="h-14 w-10 shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <h2 className="font-display text-sm sm:text-base font-bold text-[#F5F2EB] truncate max-w-full">
                            {activeInspectMovie.title}
                          </h2>
                          <span className="font-mono text-[11px] sm:text-xs text-[#E08E36] tabular-nums whitespace-nowrap">
                            {activeInspectMovie.year} · {activeInspectMovie.runtimeMin}m ·{' '}
                            {activeInspectMovie.format}
                          </span>
                        </div>
                        <p className="text-xs text-[#A8A095] truncate">
                          Dir. {activeInspectMovie.director} ·{' '}
                          {activeInspectMovie.genres.join(', ')} —{' '}
                          {activeInspectMovie.vibes.join(', ')}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setDetailModalMovie(activeInspectMovie)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#E08E36] px-3 py-1.5 text-xs font-semibold text-[#11100F] hover:bg-[#EA9E4A] whitespace-nowrap"
                      >
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        Inspect Details
                      </button>
                      {selectedMovie && (
                        <button
                          type="button"
                          onClick={() => setSelectedMovie(null)}
                          className="rounded-lg border border-[#302B27] bg-[#1A1816] px-3 py-1.5 text-xs text-[#A8A095] hover:text-[#F5F2EB] whitespace-nowrap"
                        >
                          Slide Back
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="hidden sm:flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-[#A8A095]">
                    <span className="flex items-center gap-2">
                      <Film className="h-3.5 w-3.5 shrink-0 text-[#E08E36]" aria-hidden="true" />
                      Click any bookcase to step up close, or hover/tap any spine to pull it off the shelf.
                    </span>
                    <span className="font-mono text-[11px] tabular-nums">
                      Press H to hide dock · Esc for Room View
                    </span>
                  </div>
                )}

                {/* Primary Dock Bar: Search + Sort + Bookcase Focus + Quick Toggles + Camera Presets */}
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative min-w-[165px] flex-1">
                    <Search
                      className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#A8A095]"
                      aria-hidden="true"
                    />
                    <input
                      type="search"
                      aria-label="Search movie collection"
                      value={filter.query}
                      onChange={(e) =>
                        setFilter((prev) => ({ ...prev, query: e.target.value }))
                      }
                      placeholder="Search titles, directors, vibes..."
                      className="w-full rounded-lg border border-[#302B27] bg-[#11100F] py-2 pl-8 pr-3 text-xs text-[#F5F2EB] placeholder-[#6B645C] focus:border-[#E08E36] focus:outline-none"
                    />
                  </div>

                  {/* Real-Time Library Sort Control */}
                  <select
                    aria-label="Sort movie library"
                    value={filter.sortBy}
                    onChange={(e) => {
                      const nextSort = e.target.value as ShelfFilter['sortBy'];
                      setFilter((prev) => ({ ...prev, sortBy: nextSort }));
                      const label = SORT_OPTIONS.find((o) => o.value === nextSort)?.label ?? nextSort;
                      logEvent('shelf', `Rearranged 3D library sort order to "${label}".`);
                    }}
                    className="rounded-lg border border-[#302B27] bg-[#11100F] px-2.5 py-2 text-xs font-medium text-[#F5F2EB] focus:border-[#E08E36] focus:outline-none whitespace-nowrap shrink-0"
                  >
                    {SORT_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        Sort: {opt.label}
                      </option>
                    ))}
                  </select>

                  {/* Bookcase & Cozy Room View Switcher */}
                  <div className="flex items-center gap-1 rounded-lg border border-[#302B27] bg-[#11100F] p-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedMovie(null);
                        setFocusedBookcaseIndex(null);
                        setCameraPreset('overview');
                        setPresetVersion((v) => v + 1);
                      }}
                      className={`rounded px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                        clampedFocusedBookcase === null
                          ? 'bg-[#E08E36] text-[#11100F] font-semibold'
                          : 'text-[#A8A095] hover:text-[#F5F2EB]'
                      }`}
                    >
                      Room
                    </button>
                    {totalBays > 0 && (
                      <>
                        <button
                          type="button"
                          aria-label="Previous bookcase"
                          onClick={() => {
                            setSelectedMovie(null);
                            setFocusedBookcaseIndex((prev) =>
                              prev === null ? 0 : (prev - 1 + totalBays) % totalBays
                            );
                            setCameraPreset('overview');
                            setPresetVersion((v) => v + 1);
                          }}
                          className="rounded p-1 text-[#A8A095] hover:bg-[#23201D] hover:text-[#F5F2EB]"
                        >
                          <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <select
                          aria-label="Jump to bookcase"
                          value={clampedFocusedBookcase === null ? 'room' : String(clampedFocusedBookcase)}
                          onChange={(e) => {
                            const val = e.target.value;
                            setSelectedMovie(null);
                            setFocusedBookcaseIndex(val === 'room' ? null : parseInt(val, 10));
                            setCameraPreset('overview');
                            setPresetVersion((v) => v + 1);
                          }}
                          className="bg-transparent px-1 py-0.5 font-mono text-[11px] tabular-nums text-[#F5F2EB] focus:outline-none max-w-[128px]"
                        >
                          <option value="room" className="bg-[#1A1816] text-[#F5F2EB]">
                            All {totalBays} Cases
                          </option>
                          {bookcaseSpecs.map((spec) => (
                            <option
                              key={spec.index}
                              value={String(spec.index)}
                              className="bg-[#1A1816] text-[#F5F2EB]"
                            >
                              {spec.label} · {spec.rangeLabel}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          aria-label="Next bookcase"
                          onClick={() => {
                            setSelectedMovie(null);
                            setFocusedBookcaseIndex((prev) =>
                              prev === null ? 0 : (prev + 1) % totalBays
                            );
                            setCameraPreset('overview');
                            setPresetVersion((v) => v + 1);
                          }}
                          className="rounded p-1 text-[#A8A095] hover:bg-[#23201D] hover:text-[#F5F2EB]"
                        >
                          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </>
                    )}
                  </div>

                  <button
                    type="button"
                    aria-expanded={showFiltersPanel}
                    onClick={() => setShowFiltersPanel((v) => !v)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      showFiltersPanel || isFiltered
                        ? 'border-[#E08E36] bg-[#E08E36]/15 text-[#E08E36]'
                        : 'border-[#302B27] bg-[#11100F] text-[#D6CFC5] hover:bg-[#23201D]'
                    }`}
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                    Filters
                  </button>

                  <button
                    type="button"
                    aria-expanded={showListStrip}
                    onClick={() => setShowListStrip((v) => !v)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      showListStrip
                        ? 'border-[#E08E36] bg-[#E08E36]/15 text-[#E08E36]'
                        : 'border-[#302B27] bg-[#11100F] text-[#D6CFC5] hover:bg-[#23201D]'
                    }`}
                  >
                    <List className="h-3.5 w-3.5" aria-hidden="true" />
                    Index ({filteredMovies.length})
                  </button>

                  {/* Camera Presets */}
                  <div className="hidden sm:flex items-center gap-1 rounded-lg border border-[#302B27] bg-[#11100F] p-1 shrink-0">
                    {(
                      [
                        { id: 'overview', label: 'Front' },
                        { id: 'browse', label: 'Close' },
                        { id: 'left', label: 'Left' },
                        { id: 'right', label: 'Right' },
                      ] as const
                    ).map((cam) => (
                      <button
                        key={cam.id}
                        type="button"
                        onClick={() => {
                          setCameraPreset(cam.id);
                          setPresetVersion((v) => v + 1);
                        }}
                        className={`rounded px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                          cameraPreset === cam.id
                            ? 'bg-[#2A2622] text-[#F5F2EB]'
                            : 'text-[#A8A095] hover:text-[#F5F2EB]'
                        }`}
                      >
                        {cam.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Expandable Genre / Vibe / Year / Format Filter Grid */}
                {showFiltersPanel && (
                  <div className="grid gap-2.5 border-t border-[#302B27] pt-3 sm:grid-cols-5">
                    <select
                      aria-label="Filter by genre"
                      value={filter.genre}
                      onChange={(e) =>
                        setFilter((prev) => ({ ...prev, genre: e.target.value }))
                      }
                      className="rounded-lg border border-[#302B27] bg-[#11100F] px-2.5 py-1.5 text-xs text-[#F5F2EB]"
                    >
                      <option value="All">All Genres</option>
                      {facets.genres.map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </select>

                    <select
                      aria-label="Filter by vibe"
                      value={filter.vibe}
                      onChange={(e) =>
                        setFilter((prev) => ({ ...prev, vibe: e.target.value }))
                      }
                      className="rounded-lg border border-[#302B27] bg-[#11100F] px-2.5 py-1.5 text-xs text-[#F5F2EB]"
                    >
                      <option value="All">All Vibes</option>
                      {facets.vibes.map((v) => (
                        <option key={v} value={v}>
                          {v}
                        </option>
                      ))}
                    </select>

                    <select
                      aria-label="Filter by decade"
                      value={filter.decade}
                      onChange={(e) =>
                        setFilter((prev) => ({ ...prev, decade: e.target.value }))
                      }
                      className="rounded-lg border border-[#302B27] bg-[#11100F] px-2.5 py-1.5 text-xs text-[#F5F2EB]"
                    >
                      <option value="All">All Years</option>
                      {facets.decades.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>

                    <select
                      aria-label="Filter by watched status"
                      value={filter.watched}
                      onChange={(e) =>
                        setFilter((prev) => ({
                          ...prev,
                          watched: e.target.value as ShelfFilter['watched'],
                        }))
                      }
                      className="rounded-lg border border-[#302B27] bg-[#11100F] px-2.5 py-1.5 text-xs text-[#F5F2EB]"
                    >
                      <option value="all">Watched: All</option>
                      <option value="unwatched">Unwatched Only</option>
                      <option value="watched">Watched Only</option>
                    </select>

                    <div className="flex items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-1.5 text-[11px] text-[#A8A095] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={shelfMatchesOnly}
                          onChange={(e) => setShelfMatchesOnly(e.target.checked)}
                          className="h-3.5 w-3.5 accent-[#E08E36]"
                        />
                        Isolate matches
                      </label>
                      {isFiltered && (
                        <button
                          type="button"
                          onClick={() => {
                            setFilter(DEFAULT_FILTER);
                            setShelfMatchesOnly(false);
                          }}
                          className="inline-flex items-center gap-1 text-[11px] text-[#E08E36] hover:underline whitespace-nowrap"
                        >
                          <RotateCcw className="h-3 w-3" aria-hidden="true" />
                          Reset
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {/* Horizontal Shelf Spine / Cover Index Strip */}
                {showListStrip && (
                  <div className="border-t border-[#302B27] pt-3">
                    {filteredMovies.length === 0 ? (
                      <p className="py-3 text-center text-xs text-[#A8A095]">
                        No films match these filters. Clear a filter or add a new movie.
                      </p>
                    ) : (
                      <div className="flex gap-2.5 overflow-x-auto pb-1">
                        {filteredMovies.slice(0, indexRenderLimit).map((movie) => {
                          const isSelected = selectedMovie?.id === movie.id;
                          return (
                            <button
                              key={movie.id}
                              type="button"
                              onMouseEnter={() => setHoveredMovie(movie)}
                              onMouseLeave={() => setHoveredMovie(null)}
                              onClick={() => {
                                const next = selectedMovie?.id === movie.id ? null : movie;
                                if (next) focusMovieBay(next);
                                setSelectedMovie(next);
                              }}
                              className={`flex w-28 shrink-0 flex-col gap-1.5 rounded-lg border p-1.5 text-left transition-colors ${
                                isSelected
                                  ? 'border-[#E08E36] bg-[#E08E36]/15'
                                  : 'border-[#302B27] bg-[#11100F] hover:border-[#4B433C]'
                              }`}
                            >
                              <MovieCoverArt
                                movie={movie}
                                compact
                                className="aspect-[2/3] w-full"
                              />
                              <div className="truncate text-[11px] font-semibold text-[#F5F2EB]">
                                {movie.title}
                              </div>
                              <div className="font-mono text-[10px] text-[#A8A095] tabular-nums">
                                {movie.year}
                              </div>
                            </button>
                          );
                        })}
                        {filteredMovies.length > indexRenderLimit && (
                          <button
                            type="button"
                            onClick={() => setIndexRenderLimit((n) => n + 60)}
                            className="flex w-28 shrink-0 flex-col items-center justify-center rounded-lg border border-dashed border-[#4B433C] bg-[#11100F] p-2 text-center text-xs font-medium text-[#E08E36] hover:bg-[#1E1B18]"
                          >
                            <span>Load More</span>
                            <span className="mt-1 font-mono text-[10px] text-[#A8A095]">
                              +{Math.min(60, filteredMovies.length - indexRenderLimit)} of{' '}
                              {filteredMovies.length - indexRenderLimit}
                            </span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {mode === 'roulette' && (
          <div className="h-full overflow-y-auto">
            <RouletteView
              allMovies={movies}
              filteredMovies={filteredMovies}
              isFiltered={isFiltered}
              onInspectOnShelf={handleInspectOnShelf}
              onToggleWatched={handleToggleWatched}
            />
          </div>
        )}

        {mode === 'bracket' && (
          <div className="h-full overflow-y-auto">
            <BracketView
              allMovies={movies}
              filteredMovies={filteredMovies}
              isFiltered={isFiltered}
              onInspectOnShelf={handleInspectOnShelf}
              onToggleWatched={handleToggleWatched}
            />
          </div>
        )}
      </main>

      {/* Toast Notification */}
      {toastMessage && (
        <div
          role="status"
          className="fixed right-5 top-20 z-50 rounded-lg border border-[#E08E36]/50 bg-[#1A1816] px-4 py-2.5 text-xs font-medium text-[#F5F2EB] shadow-lg"
        >
          {toastMessage}
        </div>
      )}

      {/* Confirmation Dialog for Appending New Movie to Google Sheet */}
      {pendingAppendMovie && sheetConnection && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-xl border border-[#302B27] bg-[#1A1816] p-6 space-y-4">
            <h3 className="font-display text-lg font-semibold text-[#F5F2EB]">
              Append &ldquo;{pendingAppendMovie.title}&rdquo; to Google Sheets?
            </h3>
            <p className="text-sm text-[#A8A095]">
              This will add a new row for &ldquo;{pendingAppendMovie.title}&rdquo; (
              {pendingAppendMovie.year}) to your connected sheet{' '}
              <span className="text-[#F5F2EB]">{sheetConnection.spreadsheetTitle}</span> (tab{' '}
              <span className="text-[#F5F2EB]">{sheetConnection.sheetName}</span>).
            </p>
            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  setPendingAppendMovie(null);
                  showToast(`Saved "${pendingAppendMovie.title}" locally only.`);
                }}
                className="rounded-lg border border-[#302B27] bg-[#11100F] px-4 py-2 text-xs font-medium text-[#A8A095] hover:text-[#F5F2EB]"
              >
                Skip Sheet Sync
              </button>
              <button
                type="button"
                onClick={handleConfirmAppendToSheet}
                className="rounded-lg bg-[#E08E36] px-4 py-2 text-xs font-semibold text-[#11100F] hover:bg-[#EA9E4A]"
              >
                Append Row to Sheet
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modals */}
      <AddMovieModal
        isOpen={isAddOpen}
        onClose={() => setIsAddOpen(false)}
        onAddMovie={handleAddMovie}
        hasConnectedSheet={Boolean(sheetConnection && accessToken)}
        sheetNameLabel={sheetConnection?.sheetName}
      />

      <SheetsSyncModal
        isOpen={isSheetsOpen}
        onClose={() => setIsSheetsOpen(false)}
        user={user}
        accessToken={accessToken}
        isSigningIn={isSigningIn}
        authNotice={authNotice}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
        movies={movies}
        sheetConnection={sheetConnection}
        onConnectSheet={setSheetConnection}
        onReplaceMovies={(nextMovies) => setMovies(nextMovies)}
        onMergeMovies={handleMergeMovies}
        onResetToStarter={() => setMovies(STARTER_MOVIES)}
        onLogEvent={logEvent}
      />

      <PromptDocModal
        isOpen={isPromptDocOpen}
        onClose={() => setIsPromptDocOpen(false)}
        logEntries={activityLog}
        movieCount={movies.length}
        connectedSheetLabel={
          sheetConnection
            ? `${sheetConnection.spreadsheetTitle} (${sheetConnection.sheetName})`
            : undefined
        }
      />

      <MovieDetailModal
        movie={detailModalMovie}
        onClose={() => setDetailModalMovie(null)}
        onToggleWatched={handleToggleWatched}
        onDeleteMovie={handleDeleteMovie}
      />
    </div>
  );
}
