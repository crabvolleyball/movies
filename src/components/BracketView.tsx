import { Fragment, useMemo, useState } from 'react';
import { Shuffle, Swords, Trophy } from 'lucide-react';
import type { BracketState, Movie } from '../types/movie';
import {
  advanceBracketWinner,
  findNextPlayableMatchup,
  generateBracket,
  getBracketProgress,
  getRoundLabel,
} from '../lib/bracket';
import { MovieCoverArt } from './MovieCoverArt';

interface BracketViewProps {
  allMovies: Movie[];
  filteredMovies: Movie[];
  isFiltered: boolean;
  onInspectOnShelf: (movie: Movie) => void;
  onToggleWatched: (movieId: string) => void;
}

export function BracketView({
  allMovies,
  filteredMovies,
  isFiltered,
  onInspectOnShelf,
  onToggleWatched,
}: BracketViewProps) {
  const [size, setSize] = useState<16 | 32>(allMovies.length >= 32 ? 32 : 16);
  const [useFilteredPool, setUseFilteredPool] = useState(false);

  const activePool = useFilteredPool && filteredMovies.length > 0 ? filteredMovies : allMovies;

  const [bracket, setBracket] = useState<BracketState>(() =>
    generateBracket(activePool, allMovies.length >= 32 ? 32 : 16, false)
  );
  const [focusedCoords, setFocusedCoords] = useState<{
    roundIndex: number;
    matchIndex: number;
  } | null>(null);

  const handleGenerate = (nextSize: 16 | 32 = size, nextFiltered = useFilteredPool) => {
    const pool = nextFiltered && filteredMovies.length > 0 ? filteredMovies : allMovies;
    setSize(nextSize);
    setUseFilteredPool(nextFiltered);
    setBracket(generateBracket(pool, nextSize, nextFiltered));
    setFocusedCoords(null);
  };

  const nextMatchupInfo = useMemo(() => findNextPlayableMatchup(bracket), [bracket]);
  const activeArena = useMemo(() => {
    if (focusedCoords) {
      const m = bracket.rounds[focusedCoords.roundIndex]?.[focusedCoords.matchIndex];
      if (m && m.seedA && m.seedB) {
        return {
          roundIndex: focusedCoords.roundIndex,
          matchIndex: focusedCoords.matchIndex,
          matchup: m,
        };
      }
    }
    return nextMatchupInfo;
  }, [bracket, focusedCoords, nextMatchupInfo]);

  const progress = useMemo(() => getBracketProgress(bracket), [bracket]);

  const handlePickWinner = (roundIndex: number, matchIndex: number, movieId: string) => {
    setBracket((prev) => advanceBracketWinner(prev, roundIndex, matchIndex, movieId));
    setFocusedCoords(null);
  };

  return (
    <div className="mx-auto max-w-7xl px-6 py-8 pb-24 space-y-8">
      {/* Header & Controls */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#302B27] pb-6">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-[#F5F2EB] text-balance">
            Tournament Watch Bracket
          </h1>
          <p className="mt-1.5 text-sm text-[#A8A095]">
            Can&apos;t decide what to watch? Populate a 16 or 32 movie bracket and advance your favorites round by round.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 rounded-lg border border-[#302B27] bg-[#1A1816] p-1">
            <button
              type="button"
              onClick={() => handleGenerate(16, useFilteredPool)}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                size === 16
                  ? 'bg-[#E08E36] text-[#11100F]'
                  : 'text-[#A8A095] hover:text-[#F5F2EB]'
              }`}
            >
              16 Movies
            </button>
            <button
              type="button"
              onClick={() => handleGenerate(32, useFilteredPool)}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                size === 32
                  ? 'bg-[#E08E36] text-[#11100F]'
                  : 'text-[#A8A095] hover:text-[#F5F2EB]'
              }`}
            >
              32 Movies
            </button>
          </div>

          {isFiltered && filteredMovies.length > 0 && (
            <button
              type="button"
              onClick={() => handleGenerate(size, !useFilteredPool)}
              className={`rounded-lg border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                useFilteredPool
                  ? 'border-[#E08E36] bg-[#E08E36]/15 text-[#E08E36]'
                  : 'border-[#302B27] bg-[#1A1816] text-[#A8A095] hover:text-[#F5F2EB]'
              }`}
            >
              {useFilteredPool
                ? `Using Filtered (${filteredMovies.length})`
                : `Use Filtered (${filteredMovies.length})`}
            </button>
          )}

          <button
            type="button"
            onClick={() => handleGenerate(size, useFilteredPool)}
            className="inline-flex items-center gap-2 rounded-lg bg-[#E08E36] px-4 py-2 text-sm font-semibold text-[#11100F] hover:bg-[#EA9E4A] transition-colors whitespace-nowrap shrink-0"
          >
            <Shuffle className="h-4 w-4" aria-hidden="true" />
            Reseed Bracket
          </button>
        </div>
      </div>

      {/* Champion Banner */}
      {bracket.champion && (
        <div className="rounded-xl border border-[#E08E36]/50 bg-[#1A1816] p-6 sm:p-8">
          <div className="grid gap-6 md:grid-cols-[200px_1fr] items-center">
            <MovieCoverArt movie={bracket.champion} className="aspect-[2/3] w-full max-w-[200px] mx-auto" />
            <div className="space-y-3">
              <div className="inline-flex items-center gap-2 text-xs font-mono text-[#E08E36]">
                <Trophy className="h-4 w-4" aria-hidden="true" />
                {bracket.size}-FILM BRACKET CHAMPION
              </div>
              <h2 className="font-display text-3xl font-bold text-[#F5F2EB]">
                {bracket.champion.title}
              </h2>
              <p className="text-sm text-[#A8A095] font-mono tabular-nums">
                {bracket.champion.year} · {bracket.champion.director} · {bracket.champion.runtimeMin}m
              </p>
              <p className="text-sm text-[#D6CFC5] max-w-2xl leading-relaxed">
                {bracket.champion.synopsis}
              </p>
              <div className="flex flex-wrap gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => onInspectOnShelf(bracket.champion!)}
                  className="rounded-lg bg-[#E08E36] px-4 py-2 text-sm font-semibold text-[#11100F] hover:bg-[#EA9E4A] transition-colors whitespace-nowrap"
                >
                  Grab Off 3D Shelf
                </button>
                <button
                  type="button"
                  onClick={() => onToggleWatched(bracket.champion!.id)}
                  className="rounded-lg border border-[#302B27] bg-[#11100F] px-4 py-2 text-sm font-medium text-[#F5F2EB] hover:bg-[#23201D] transition-colors whitespace-nowrap"
                >
                  {bracket.champion.watched ? 'Marked as Watched' : 'Mark as Watched'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Active Head-to-Head Matchup Arena */}
      {!bracket.champion && activeArena && activeArena.matchup.seedA && activeArena.matchup.seedB && (
        <section className="rounded-xl border border-[#302B27] bg-[#1A1816] p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#302B27] pb-3">
            <div className="flex items-center gap-2">
              <Swords className="h-4 w-4 text-[#E08E36]" aria-hidden="true" />
              <h2 className="font-display text-lg font-semibold text-[#F5F2EB]">
                {getRoundLabel(activeArena.roundIndex, bracket.rounds.length)} — Match{' '}
                {activeArena.matchIndex + 1}
              </h2>
            </div>
            <span className="text-xs font-mono text-[#A8A095] tabular-nums">
              {progress.completed} / {progress.total} matchups decided
            </span>
          </div>

          <div className="grid gap-5 md:grid-cols-[1fr_auto_1fr] items-stretch">
            {[activeArena.matchup.seedA, activeArena.matchup.seedB].map((contender, idx) => {
              const isPicked = activeArena.matchup.winnerId === contender.id;
              return (
                <Fragment key={contender.id}>
                  {idx === 1 && (
                    <div className="flex items-center justify-center text-xs font-mono uppercase tracking-widest text-[#A8A095]">
                      VS
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      handlePickWinner(
                        activeArena.roundIndex,
                        activeArena.matchIndex,
                        contender.id
                      )
                    }
                    className={`group flex flex-col sm:flex-row gap-4 rounded-xl border p-4 text-left transition-colors ${
                      isPicked
                        ? 'border-[#E08E36] bg-[#E08E36]/10'
                        : 'border-[#302B27] bg-[#11100F] hover:border-[#E08E36]/70 hover:bg-[#171513]'
                    }`}
                  >
                    <MovieCoverArt
                      movie={contender}
                      className="aspect-[2/3] w-28 shrink-0 mx-auto sm:mx-0"
                    />
                    <div className="flex flex-1 flex-col justify-between min-w-0 space-y-2">
                      <div>
                        <h3 className="font-display text-xl font-bold text-[#F5F2EB] group-hover:text-[#E08E36] transition-colors">
                          {contender.title}
                        </h3>
                        <p className="mt-1 text-xs font-mono text-[#A8A095] tabular-nums">
                          {contender.year} · {contender.director} · {contender.runtimeMin}m
                        </p>
                        <p className="mt-2 text-xs text-[#D6CFC5] line-clamp-3 leading-relaxed">
                          {contender.synopsis}
                        </p>
                      </div>
                      <div className="flex items-center justify-between pt-2 text-xs">
                        <span className="text-[#A8A095] truncate">
                          {contender.genres.slice(0, 2).join(' · ')}
                        </span>
                        <span className="font-semibold text-[#E08E36] whitespace-nowrap ml-2">
                          Advance Film →
                        </span>
                      </div>
                    </div>
                  </button>
                </Fragment>
              );
            })}
          </div>
        </section>
      )}

      {/* Full Scrollable Bracket Tree */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-semibold text-[#F5F2EB]">
            Full Bracket Tree
          </h2>
          <span className="text-xs font-mono text-[#A8A095] tabular-nums">
            {progress.completed} of {progress.total} picks complete
          </span>
        </div>

        <div className="overflow-x-auto pb-4">
          <div className="inline-flex gap-5 min-w-full">
            {bracket.rounds.map((round, rIdx) => (
              <div key={rIdx} className="flex w-60 shrink-0 flex-col gap-3">
                <div className="border-b border-[#302B27] pb-2 text-xs font-mono text-[#E08E36] uppercase tracking-wider">
                  {getRoundLabel(rIdx, bracket.rounds.length)}
                </div>

                <div className="flex flex-1 flex-col justify-around gap-3">
                  {round.map((match, mIdx) => {
                    const isFocused =
                      activeArena?.roundIndex === rIdx && activeArena?.matchIndex === mIdx;
                    const canFocus = Boolean(match.seedA && match.seedB);
                    return (
                      <div
                        key={match.id}
                        className={`rounded-lg border p-2.5 space-y-1.5 transition-colors ${
                          isFocused
                            ? 'border-[#E08E36] bg-[#23201D]'
                            : 'border-[#302B27] bg-[#1A1816]'
                        }`}
                      >
                        {[match.seedA, match.seedB].map((contender, slotIdx) => {
                          const isWinner =
                            Boolean(contender && match.winnerId === contender.id);
                          return (
                            <button
                              key={slotIdx}
                              type="button"
                              disabled={!contender || !canFocus}
                              onClick={() => {
                                if (!contender) return;
                                if (canFocus) {
                                  handlePickWinner(rIdx, mIdx, contender.id);
                                }
                              }}
                              className={`w-full flex items-center justify-between gap-2 rounded px-2 py-1.5 text-left text-xs transition-colors ${
                                isWinner
                                  ? 'bg-[#E08E36]/20 text-[#F5F2EB] font-semibold'
                                  : contender
                                    ? 'bg-[#11100F] text-[#D6CFC5] hover:bg-[#2A2622]'
                                    : 'bg-[#11100F]/40 text-[#6B645C] cursor-default'
                              }`}
                            >
                              <span className="truncate">
                                {contender ? contender.title : match.isBye ? 'BYE' : 'TBD'}
                              </span>
                              {contender && (
                                <span className="font-mono text-[10px] text-[#A8A095] tabular-nums shrink-0">
                                  {contender.year}
                                </span>
                              )}
                            </button>
                          );
                        })}
                        {canFocus && !match.winnerId && (
                          <button
                            type="button"
                            onClick={() => setFocusedCoords({ roundIndex: rIdx, matchIndex: mIdx })}
                            className="w-full text-center text-[11px] font-medium text-[#E08E36] hover:underline pt-0.5"
                          >
                            Compare in Arena
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
