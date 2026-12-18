import { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2, Plus, Search, X } from 'lucide-react';
import type { Movie } from '../types/movie';
import { pickPaletteForTitle } from '../lib/sheets';
import { lookupMoviesClient, type MovieLookupCandidate as LookupCandidate } from '../lib/movieLookup';

interface AddMovieModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAddMovie: (movie: Movie, alsoSyncToSheet: boolean) => Promise<void>;
  hasConnectedSheet: boolean;
  sheetNameLabel?: string;
}

export function AddMovieModal({
  isOpen,
  onClose,
  onAddMovie,
  hasConnectedSheet,
  sheetNameLabel,
}: AddMovieModalProps) {
  const [lookupQuery, setLookupQuery] = useState('');
  const [isLookingUp, setIsLookingUp] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [candidates, setCandidates] = useState<LookupCandidate[]>([]);

  const [title, setTitle] = useState('');
  const [year, setYear] = useState('2024');
  const [director, setDirector] = useState('');
  const [genresText, setGenresText] = useState('');
  const [vibesText, setVibesText] = useState('');
  const [runtimeMin, setRuntimeMin] = useState('115');
  const [rating, setRating] = useState('PG-13');
  const [format, setFormat] = useState<Movie['format']>('Blu-ray');
  const [coverUrl, setCoverUrl] = useState('');
  const [synopsis, setSynopsis] = useState('');
  const [notes, setNotes] = useState('');
  const [watched, setWatched] = useState(false);
  const [syncToSheet, setSyncToSheet] = useState(hasConnectedSheet);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const lookupSeqRef = useRef(0);

  const applyCandidate = useCallback((c: LookupCandidate) => {
    setTitle(c.title);
    setYear(String(c.year));
    setDirector(c.director);
    setGenresText(c.genres.join(', '));
    setVibesText(c.vibes.join(', '));
    setRuntimeMin(String(c.runtimeMin));
    setRating(c.rating);
    setCoverUrl(c.coverUrl ?? '');
    setSynopsis(c.synopsis);
    setFormError(null);
  }, []);

  const runLookup = useCallback(
    async (queryText: string, silentIfEmpty = false) => {
      const q = queryText.trim();
      if (!q) {
        if (!silentIfEmpty) {
          setLookupError('Type a movie title first to look up its cover and details.');
        }
        return;
      }

      const reqId = ++lookupSeqRef.current;
      setIsLookingUp(true);
      setLookupError(null);

      try {
        const results = await lookupMoviesClient(q);
        if (lookupSeqRef.current !== reqId) return;
        if (results.length === 0) {
          setCandidates([]);
          if (!silentIfEmpty) {
            setLookupError('No matches found. You can still enter the movie details manually below.');
          }
        } else {
          setCandidates(results);
          applyCandidate(results[0]);
        }
      } catch (err) {
        if (lookupSeqRef.current !== reqId) return;
        if (!silentIfEmpty) {
          setLookupError(
            err instanceof Error
              ? err.message
              : 'Lookup unavailable offline — fill in details manually below.'
          );
        }
      } finally {
        if (lookupSeqRef.current === reqId) {
          setIsLookingUp(false);
        }
      }
    },
    [applyCandidate]
  );

  // Automatically search movie databases shortly after the user finishes typing
  useEffect(() => {
    if (!isOpen) return;
    const trimmed = lookupQuery.trim();
    if (trimmed.length < 3) return;
    const timer = window.setTimeout(() => {
      void runLookup(trimmed, true);
    }, 550);
    return () => window.clearTimeout(timer);
  }, [isOpen, lookupQuery, runLookup]);

  if (!isOpen) return null;

  const handleLookup = async (e?: React.FormEvent) => {
    e?.preventDefault();
    await runLookup(lookupQuery || title, false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setFormError('Movie title is required.');
      return;
    }

    const parsedYear = parseInt(year, 10);
    if (!Number.isFinite(parsedYear) || parsedYear < 1888 || parsedYear > 2100) {
      setFormError('Please enter a valid release year (e.g. 1999).');
      return;
    }

    const palette = pickPaletteForTitle(cleanTitle);
    const genres = genresText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const vibes = vibesText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const newMovie: Movie = {
      id: `movie-${Date.now()}-${cleanTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 20)}`,
      title: cleanTitle,
      year: parsedYear,
      director: director.trim() || 'Unknown Director',
      genres: genres.length > 0 ? genres : ['Drama'],
      vibes: vibes.length > 0 ? vibes : ['Weekend Pick'],
      runtimeMin: Math.max(1, parseInt(runtimeMin, 10) || 110),
      rating: rating.trim() || 'NR',
      format,
      synopsis: synopsis.trim() || `Added to your physical media shelf (${parsedYear}).`,
      coverUrl: coverUrl.trim() || undefined,
      spineColor: palette.spineColor,
      accentColor: palette.accentColor,
      watched,
      notes: notes.trim() || undefined,
      addedAt: new Date().toISOString().slice(0, 10),
    };

    setIsSaving(true);
    setFormError(null);
    try {
      await onAddMovie(newMovie, hasConnectedSheet && syncToSheet);
      setLookupQuery('');
      setCandidates([]);
      setTitle('');
      setDirector('');
      setGenresText('');
      setVibesText('');
      setCoverUrl('');
      setSynopsis('');
      setNotes('');
      setWatched(false);
      onClose();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save movie.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-movie-title"
    >
      <div className="relative flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-[#302B27] bg-[#1A1816] text-[#F5F2EB]">
        <div className="flex items-center justify-between border-b border-[#302B27] px-6 py-4">
          <h2 id="add-movie-title" className="font-display text-xl font-semibold">
            Add Movie to Shelf
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Add Movie dialog"
            className="rounded-lg p-1.5 text-[#A8A095] hover:bg-[#23201D] hover:text-[#F5F2EB]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="overflow-y-auto px-6 py-5 space-y-6">
          {/* Quick Cover & Metadata Lookup */}
          <form onSubmit={handleLookup} className="space-y-3">
            <label
              htmlFor="movie-lookup-input"
              className="block text-xs font-medium text-[#A8A095]"
            >
              Type a movie title to auto-fill DVD cover art &amp; info
            </label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#A8A095]"
                  aria-hidden="true"
                />
                <input
                  id="movie-lookup-input"
                  type="text"
                  value={lookupQuery}
                  onChange={(e) => setLookupQuery(e.target.value)}
                  placeholder="e.g. Inception, The Shining, Dune..."
                  className="w-full rounded-lg border border-[#302B27] bg-[#11100F] py-2.5 pl-9 pr-3 text-sm text-[#F5F2EB] placeholder-[#6B645C] focus:border-[#E08E36] focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={isLookingUp}
                className="inline-flex items-center gap-2 rounded-lg bg-[#2A2622] px-4 py-2.5 text-sm font-medium text-[#F5F2EB] hover:bg-[#36302B] transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
              >
                {isLookingUp ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Search className="h-4 w-4" aria-hidden="true" />
                )}
                Look Up
              </button>
            </div>
            {lookupError && <p className="text-xs text-amber-300">{lookupError}</p>}

            {candidates.length > 0 && (
              <div className="flex gap-2 overflow-x-auto pb-1">
                {candidates.slice(0, 4).map((c, idx) => (
                  <button
                    key={`${c.title}-${idx}`}
                    type="button"
                    onClick={() => applyCandidate(c)}
                    className={`flex items-center gap-2.5 rounded-lg border px-3 py-2 text-left text-xs transition-colors shrink-0 ${
                      title === c.title && year === String(c.year)
                        ? 'border-[#E08E36] bg-[#E08E36]/15'
                        : 'border-[#302B27] bg-[#11100F] hover:border-[#4B433C]'
                    }`}
                  >
                    {c.coverUrl && (
                      <img
                        src={c.coverUrl}
                        alt={c.title}
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          e.currentTarget.style.display = 'none';
                        }}
                        className="h-10 w-7 rounded object-cover bg-[#1A1816]"
                      />
                    )}
                    <div className="max-w-[160px]">
                      <div className="font-semibold text-[#F5F2EB] truncate">{c.title}</div>
                      <div className="text-[11px] text-[#A8A095] font-mono tabular-nums">
                        {c.year} · {c.genres[0]}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </form>

          {/* Movie Form */}
          <form id="add-movie-form" onSubmit={handleSubmit} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-[1fr_110px]">
              <div>
                <label htmlFor="add-title" className="block text-xs font-medium text-[#A8A095] mb-1">
                  Title
                </label>
                <input
                  id="add-title"
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Movie title"
                  className="w-full rounded-lg border border-[#302B27] bg-[#11100F] px-3 py-2 text-sm text-[#F5F2EB] focus:border-[#E08E36] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="add-year" className="block text-xs font-medium text-[#A8A095] mb-1">
                  Year
                </label>
                <input
                  id="add-year"
                  type="number"
                  value={year}
                  onChange={(e) => setYear(e.target.value)}
                  className="w-full rounded-lg border border-[#302B27] bg-[#11100F] px-3 py-2 text-sm font-mono tabular-nums text-[#F5F2EB] focus:border-[#E08E36] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="add-director" className="block text-xs font-medium text-[#A8A095] mb-1">
                  Director
                </label>
                <input
                  id="add-director"
                  type="text"
                  value={director}
                  onChange={(e) => setDirector(e.target.value)}
                  placeholder="e.g. Christopher Nolan"
                  className="w-full rounded-lg border border-[#302B27] bg-[#11100F] px-3 py-2 text-sm text-[#F5F2EB] focus:border-[#E08E36] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="add-format" className="block text-xs font-medium text-[#A8A095] mb-1">
                  Disc Format
                </label>
                <select
                  id="add-format"
                  value={format}
                  onChange={(e) => setFormat(e.target.value as Movie['format'])}
                  className="w-full rounded-lg border border-[#302B27] bg-[#11100F] px-3 py-2 text-sm text-[#F5F2EB] focus:border-[#E08E36] focus:outline-none"
                >
                  <option value="DVD">DVD</option>
                  <option value="Blu-ray">Blu-ray</option>
                  <option value="4K UHD">4K UHD</option>
                  <option value="Criterion">Criterion</option>
                </select>
              </div>
              <div>
                <label htmlFor="add-runtime" className="block text-xs font-medium text-[#A8A095] mb-1">
                  Runtime (min)
                </label>
                <input
                  id="add-runtime"
                  type="number"
                  value={runtimeMin}
                  onChange={(e) => setRuntimeMin(e.target.value)}
                  className="w-full rounded-lg border border-[#302B27] bg-[#11100F] px-3 py-2 text-sm font-mono tabular-nums text-[#F5F2EB] focus:border-[#E08E36] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="add-genres" className="block text-xs font-medium text-[#A8A095] mb-1">
                  Genres (comma-separated)
                </label>
                <input
                  id="add-genres"
                  type="text"
                  value={genresText}
                  onChange={(e) => setGenresText(e.target.value)}
                  placeholder="Sci-Fi, Thriller"
                  className="w-full rounded-lg border border-[#302B27] bg-[#11100F] px-3 py-2 text-sm text-[#F5F2EB] focus:border-[#E08E36] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="add-vibes" className="block text-xs font-medium text-[#A8A095] mb-1">
                  Vibes (comma-separated)
                </label>
                <input
                  id="add-vibes"
                  type="text"
                  value={vibesText}
                  onChange={(e) => setVibesText(e.target.value)}
                  placeholder="Mind-Bending, Cozy Late Night"
                  className="w-full rounded-lg border border-[#302B27] bg-[#11100F] px-3 py-2 text-sm text-[#F5F2EB] focus:border-[#E08E36] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-[1fr_110px]">
              <div>
                <label htmlFor="add-cover" className="block text-xs font-medium text-[#A8A095] mb-1">
                  Cover / Poster URL (optional)
                </label>
                <input
                  id="add-cover"
                  type="url"
                  value={coverUrl}
                  onChange={(e) => setCoverUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full rounded-lg border border-[#302B27] bg-[#11100F] px-3 py-2 text-sm text-[#F5F2EB] focus:border-[#E08E36] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="add-rating" className="block text-xs font-medium text-[#A8A095] mb-1">
                  Rating
                </label>
                <input
                  id="add-rating"
                  type="text"
                  value={rating}
                  onChange={(e) => setRating(e.target.value)}
                  className="w-full rounded-lg border border-[#302B27] bg-[#11100F] px-3 py-2 text-sm text-[#F5F2EB] focus:border-[#E08E36] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="add-synopsis" className="block text-xs font-medium text-[#A8A095] mb-1">
                Synopsis
              </label>
              <textarea
                id="add-synopsis"
                rows={2}
                value={synopsis}
                onChange={(e) => setSynopsis(e.target.value)}
                placeholder="Short description..."
                className="w-full rounded-lg border border-[#302B27] bg-[#11100F] px-3 py-2 text-sm text-[#F5F2EB] focus:border-[#E08E36] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="add-notes" className="block text-xs font-medium text-[#A8A095] mb-1">
                Personal Notes (optional)
              </label>
              <input
                id="add-notes"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Steelbook edition, gift from..."
                className="w-full rounded-lg border border-[#302B27] bg-[#11100F] px-3 py-2 text-sm text-[#F5F2EB] focus:border-[#E08E36] focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-6 pt-1">
              <label className="inline-flex items-center gap-2 text-sm text-[#D6CFC5] cursor-pointer">
                <input
                  type="checkbox"
                  checked={watched}
                  onChange={(e) => setWatched(e.target.checked)}
                  className="h-4 w-4 rounded border-[#302B27] accent-[#E08E36]"
                />
                Already watched
              </label>

              {hasConnectedSheet && (
                <label className="inline-flex items-center gap-2 text-sm text-[#E08E36] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={syncToSheet}
                    onChange={(e) => setSyncToSheet(e.target.checked)}
                    className="h-4 w-4 rounded border-[#302B27] accent-[#E08E36]"
                  />
                  Also append row to Google Sheet ({sheetNameLabel || 'Connected'})
                </label>
              )}
            </div>

            {formError && (
              <p className="rounded-lg border border-red-900/60 bg-red-950/40 px-3 py-2 text-xs text-red-200">
                {formError}
              </p>
            )}
          </form>
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-[#302B27] px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[#302B27] bg-[#11100F] px-4 py-2 text-sm font-medium text-[#A8A095] hover:text-[#F5F2EB] whitespace-nowrap"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="add-movie-form"
            disabled={isSaving}
            className="inline-flex items-center gap-2 rounded-lg bg-[#E08E36] px-5 py-2 text-sm font-semibold text-[#11100F] hover:bg-[#EA9E4A] transition-colors disabled:opacity-50 whitespace-nowrap"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            {isSaving ? 'Adding...' : 'Add to Collection'}
          </button>
        </div>
      </div>
    </div>
  );
}
