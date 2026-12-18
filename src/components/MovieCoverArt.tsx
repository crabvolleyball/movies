import { useEffect, useState } from 'react';
import { Film } from 'lucide-react';
import type { Movie } from '../types/movie';

interface MovieCoverArtProps {
  movie: Movie;
  className?: string;
  compact?: boolean;
}

function compactFormatLabel(format: Movie['format']): string {
  switch (format) {
    case '4K UHD':
      return '4K';
    case 'Blu-ray':
      return 'BD';
    case 'Criterion':
      return 'CRIT';
    case 'DVD':
    default:
      return 'DVD';
  }
}

export function MovieCoverArt({ movie, className = '', compact = false }: MovieCoverArtProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const [useDirect, setUseDirect] = useState(false);

  useEffect(() => {
    setImgFailed(false);
    setUseDirect(false);
  }, [movie.id, movie.coverUrl]);

  const src = movie.coverUrl
    ? useDirect || movie.coverUrl.startsWith('/') || movie.coverUrl.startsWith('data:')
      ? movie.coverUrl
      : `/api/image-proxy?url=${encodeURIComponent(movie.coverUrl)}`
    : null;

  const showImg = Boolean(src && !imgFailed);

  return (
    <div
      className={`relative overflow-hidden rounded-lg border border-[#302B27] bg-[#1A1816] select-none ${className}`}
      style={{
        background: `radial-gradient(circle at 65% 28%, ${movie.accentColor}38, transparent 65%), linear-gradient(160deg, ${movie.spineColor}, #121110)`,
      }}
    >
      {showImg ? (
        <img
          src={src!}
          alt={`${movie.title} (${movie.year}) cover`}
          loading="lazy"
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover"
          onError={() => {
            if (!useDirect && src?.startsWith('/api/image-proxy')) {
              setUseDirect(true);
            } else {
              setImgFailed(true);
            }
          }}
        />
      ) : (
        <div className={`flex h-full w-full flex-col justify-between ${compact ? 'p-1.5' : 'p-3'}`}>
          <div
            className={`flex items-center justify-between gap-1 font-mono tracking-wider text-[#F5F2EB]/70 border-b border-white/10 ${
              compact ? 'text-[8px] pb-1' : 'text-[10px] pb-1.5'
            }`}
          >
            <span className="truncate">{compact ? compactFormatLabel(movie.format) : movie.format}</span>
            <span className="tabular-nums shrink-0">{movie.year}</span>
          </div>

          <div className="my-auto flex flex-col items-center justify-center py-1 text-center min-h-0">
            <div
              className={`flex items-center justify-center rounded-full border border-white/15 shrink-0 ${
                compact ? 'mb-1 h-5 w-5' : 'mb-2 h-10 w-10'
              }`}
              style={{ backgroundColor: `${movie.accentColor}26`, color: movie.accentColor }}
            >
              <Film className={compact ? 'h-2.5 w-2.5' : 'h-4 w-4'} aria-hidden="true" />
            </div>
            <p
              className={`font-display font-bold leading-tight text-[#F5F2EB] w-full ${
                compact ? 'text-[10px] line-clamp-2' : 'text-sm line-clamp-3'
              }`}
            >
              {movie.title}
            </p>
            {!compact && (
              <p className="mt-1 text-[11px] text-[#A8A095] truncate max-w-full">
                {movie.director}
              </p>
            )}
          </div>

          <div
            className="h-1 w-full rounded-full shrink-0"
            style={{ backgroundColor: movie.accentColor }}
          />
        </div>
      )}
    </div>
  );
}
