import { Check, Trash2, X } from 'lucide-react';
import type { Movie } from '../types/movie';
import { MovieCoverArt } from './MovieCoverArt';

interface MovieDetailModalProps {
  movie: Movie | null;
  onClose: () => void;
  onToggleWatched: (movieId: string) => void;
  onDeleteMovie: (movieId: string) => void;
}

export function MovieDetailModal({
  movie,
  onClose,
  onToggleWatched,
  onDeleteMovie,
}: MovieDetailModalProps) {
  if (!movie) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="movie-detail-title"
    >
      <div className="relative w-full max-w-2xl overflow-hidden rounded-xl border border-[#302B27] bg-[#1A1816] text-[#F5F2EB]">
        <button
          type="button"
          onClick={onClose}
          aria-label={`Close details for ${movie.title}`}
          className="absolute right-4 top-4 rounded-lg p-1.5 text-[#A8A095] hover:bg-[#23201D] hover:text-[#F5F2EB]"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>

        <div className="grid gap-6 p-6 sm:grid-cols-[190px_1fr] items-start">
          <MovieCoverArt movie={movie} className="aspect-[2/3] w-full max-w-[190px] mx-auto" />

          <div className="space-y-4 pr-6">
            <div>
              <div className="text-xs font-mono text-[#E08E36] tabular-nums">
                {movie.format} · {movie.shelfLocation || 'On Shelf'}
              </div>
              <h2 id="movie-detail-title" className="mt-1 font-display text-2xl font-bold text-[#F5F2EB]">
                {movie.title}
              </h2>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs font-mono text-[#A8A095] tabular-nums">
                <span>{movie.year}</span>
                <span aria-hidden="true">·</span>
                <span>{movie.director}</span>
                <span aria-hidden="true">·</span>
                <span>{movie.runtimeMin}m</span>
                <span aria-hidden="true">·</span>
                <span>{movie.rating}</span>
              </div>
            </div>

            <p className="text-sm leading-relaxed text-[#D6CFC5]">{movie.synopsis}</p>

            <div className="space-y-1.5 text-xs">
              <div>
                <span className="text-[#A8A095]">Genres: </span>
                <span className="text-[#F5F2EB]">{movie.genres.join(' · ')}</span>
              </div>
              <div>
                <span className="text-[#A8A095]">Vibes: </span>
                <span className="text-[#E08E36]">{movie.vibes.join(' · ')}</span>
              </div>
              {movie.notes && (
                <div>
                  <span className="text-[#A8A095]">Notes: </span>
                  <span className="text-[#D6CFC5]">{movie.notes}</span>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => onToggleWatched(movie.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                  movie.watched
                    ? 'bg-emerald-950/60 border border-emerald-700/50 text-emerald-200'
                    : 'bg-[#E08E36] text-[#11100F] hover:bg-[#EA9E4A]'
                }`}
              >
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                {movie.watched ? 'Watched' : 'Mark as Watched'}
              </button>

              <button
                type="button"
                onClick={() => {
                  onDeleteMovie(movie.id);
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-900/50 bg-red-950/30 px-3.5 py-2 text-xs font-medium text-red-200 hover:bg-red-900/40 whitespace-nowrap"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Remove
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
