import { useState } from 'react';
import { Check, Dices, RotateCcw, Sparkles, Trophy, X } from 'lucide-react';
import type { Movie, RouletteState } from '../types/movie';
import {
  createInitialRouletteState,
  crownRouletteWinner,
  eliminatePlayerChoice,
  getRemainingRouletteMovies,
  spinFinalistTiebreaker,
  spinRouletteChoices,
  toggleFinalElimination,
} from '../lib/roulette';
import { MovieCoverArt } from './MovieCoverArt';

interface RouletteViewProps {
  allMovies: Movie[];
  filteredMovies: Movie[];
  isFiltered: boolean;
  onInspectOnShelf: (movie: Movie) => void;
  onToggleWatched: (movieId: string) => void;
}

export function RouletteView({
  allMovies,
  filteredMovies,
  isFiltered,
  onInspectOnShelf,
  onToggleWatched,
}: RouletteViewProps) {
  const [p1Name, setP1Name] = useState('Alex');
  const [p2Name, setP2Name] = useState('Sam');
  const [useFilteredPool, setUseFilteredPool] = useState(false);
  const [state, setState] = useState<RouletteState>(() =>
    createInitialRouletteState('Alex', 'Sam', false)
  );
  const [spinning, setSpinning] = useState(false);

  const activePool = useFilteredPool && filteredMovies.length > 0 ? filteredMovies : allMovies;

  const handleSpin = () => {
    if (activePool.length === 0) return;
    setSpinning(true);
    window.setTimeout(() => {
      setState(spinRouletteChoices(activePool, p1Name, p2Name, useFilteredPool));
      setSpinning(false);
    }, 260);
  };

  const handleReset = () => {
    setState(createInitialRouletteState(p1Name, p2Name, useFilteredPool));
  };

  const { player1Remaining, player2Remaining, allFinalists } =
    getRemainingRouletteMovies(state);

  return (
    <div className="mx-auto max-w-6xl px-6 py-8 pb-24">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#302B27] pb-6">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-[#F5F2EB] text-balance">
            Two-Player Movie Roulette
          </h1>
          <p className="mt-1.5 text-sm text-[#A8A095]">
            Enter two names, spin 3 random picks each, eliminate 1 from each person to leave 2 choices apiece, then pick tonight&apos;s feature.
          </p>
        </div>

        {state.phase !== 'setup' && (
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-2 rounded-lg border border-[#302B27] bg-[#1A1816] px-4 py-2 text-sm font-medium text-[#F5F2EB] hover:bg-[#23201D] transition-colors whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            New Roulette
          </button>
        )}
      </div>

      {/* Setup Panel */}
      {state.phase === 'setup' && (
        <div className="mt-8 grid gap-8 lg:grid-cols-[1.2fr_0.8fr] items-stretch">
          <div className="rounded-xl border border-[#302B27] bg-[#1A1816] p-6 space-y-6">
            <h2 className="font-display text-xl font-semibold text-[#F5F2EB]">
              Players &amp; Draw Pool
            </h2>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="roulette-p1"
                  className="block text-xs font-medium text-[#A8A095] mb-1.5"
                >
                  First Person&apos;s Name
                </label>
                <input
                  id="roulette-p1"
                  type="text"
                  value={p1Name}
                  onChange={(e) => setP1Name(e.target.value)}
                  placeholder="e.g. Tommy"
                  className="w-full rounded-lg border border-[#302B27] bg-[#11100F] px-3.5 py-2.5 text-sm text-[#F5F2EB] placeholder-[#6B645C] focus:border-[#E08E36] focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="roulette-p2"
                  className="block text-xs font-medium text-[#A8A095] mb-1.5"
                >
                  Second Person&apos;s Name
                </label>
                <input
                  id="roulette-p2"
                  type="text"
                  value={p2Name}
                  onChange={(e) => setP2Name(e.target.value)}
                  placeholder="e.g. Jordan"
                  className="w-full rounded-lg border border-[#302B27] bg-[#11100F] px-3.5 py-2.5 text-sm text-[#F5F2EB] placeholder-[#6B645C] focus:border-[#E08E36] focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-2">
              <span className="block text-xs font-medium text-[#A8A095]">
                Random Draw Source
              </span>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setUseFilteredPool(false)}
                  className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                    !useFilteredPool
                      ? 'bg-[#E08E36] text-[#11100F]'
                      : 'border border-[#302B27] bg-[#11100F] text-[#A8A095] hover:text-[#F5F2EB]'
                  }`}
                >
                  Whole Collection ({allMovies.length})
                </button>
                <button
                  type="button"
                  disabled={!isFiltered || filteredMovies.length === 0}
                  onClick={() => setUseFilteredPool(true)}
                  className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 disabled:opacity-45 disabled:cursor-not-allowed ${
                    useFilteredPool
                      ? 'bg-[#E08E36] text-[#11100F]'
                      : 'border border-[#302B27] bg-[#11100F] text-[#A8A095] hover:text-[#F5F2EB]'
                  }`}
                >
                  Filtered Shelf ({filteredMovies.length})
                </button>
              </div>
            </div>

            <div className="pt-2">
              <button
                type="button"
                onClick={handleSpin}
                disabled={activePool.length === 0 || spinning}
                className="inline-flex items-center gap-2.5 rounded-lg bg-[#E08E36] px-6 py-3 text-sm font-semibold text-[#11100F] hover:bg-[#EA9E4A] transition-colors disabled:opacity-50 whitespace-nowrap"
              >
                <Dices className="h-4 w-4" aria-hidden="true" />
                {spinning ? 'Drawing 3 Choices Each...' : 'Spin 3 Choices Each'}
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-[#302B27] bg-[#1A1816] p-6 flex flex-col justify-between">
            <div className="space-y-4">
              <h2 className="font-display text-xl font-semibold text-[#F5F2EB]">
                How Elimination Works
              </h2>
              <ol className="space-y-3 text-sm text-[#A8A095]">
                <li className="flex gap-3">
                  <span className="font-mono text-xs text-[#E08E36] pt-0.5 tabular-nums">01.</span>
                  <span>
                    Both players receive 3 randomly rolled movies from your{' '}
                    {useFilteredPool ? 'filtered selection' : 'entire shelf'}.
                  </span>
                </li>
                <li className="flex gap-3">
                  <span className="font-mono text-xs text-[#E08E36] pt-0.5 tabular-nums">02.</span>
                  <span>
                    Each person vetoes 1 movie from their 3 picks, narrowing each side down to 2 contenders.
                  </span>
                </li>
                <li className="flex gap-3">
                  <span className="font-mono text-xs text-[#E08E36] pt-0.5 tabular-nums">03.</span>
                  <span>
                    In the Final Showdown, vote down or spin the finalist wheel to crown tonight&apos;s pick.
                  </span>
                </li>
              </ol>
            </div>
            <p className="mt-6 border-t border-[#302B27] pt-4 text-xs text-[#A8A095] font-mono tabular-nums">
              Available pool: {activePool.length} films
            </p>
          </div>
        </div>
      )}

      {/* Elimination Round (3 -> 2 each) */}
      {state.phase === 'eliminate' && (
        <div className="mt-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#302B27] bg-[#1A1816] px-5 py-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#F5F2EB]">
                Round 1: Eliminate 1 Choice Per Person
              </h2>
              <p className="text-xs text-[#A8A095]">
                Click &ldquo;Eliminate&rdquo; on 1 film for {state.player1.name} and 1 film for{' '}
                {state.player2.name} to advance with 2 choices left each.
              </p>
            </div>
            <div className="text-xs font-mono text-[#E08E36] tabular-nums">
              {state.player1.eliminatedId ? '1/1' : '0/1'} {state.player1.name} ·{' '}
              {state.player2.eliminatedId ? '1/1' : '0/1'} {state.player2.name}
            </div>
          </div>

          <div className="grid gap-8 lg:grid-cols-2">
            {(
              [
                { key: 'player1' as const, player: state.player1 },
                { key: 'player2' as const, player: state.player2 },
              ] as const
            ).map(({ key, player }) => (
              <section
                key={key}
                className="rounded-xl border border-[#302B27] bg-[#1A1816] p-5 space-y-4"
              >
                <div className="flex items-center justify-between border-b border-[#302B27] pb-3">
                  <h3 className="font-display text-lg font-semibold text-[#F5F2EB]">
                    {player.name}&apos;s 3 Rolls
                  </h3>
                  <span className="text-xs font-mono text-[#A8A095] tabular-nums">
                    {player.eliminatedId ? '2 remaining' : 'Pick 1 to eliminate'}
                  </span>
                </div>

                <div className="space-y-3">
                  {player.picks.map((movie) => {
                    const isEliminated = player.eliminatedId === movie.id;
                    return (
                      <div
                        key={movie.id}
                        className={`flex items-center gap-4 rounded-lg border p-3 transition-opacity ${
                          isEliminated
                            ? 'border-[#302B27] bg-[#11100F]/60 opacity-45'
                            : 'border-[#302B27] bg-[#11100F]'
                        }`}
                      >
                        <MovieCoverArt
                          movie={movie}
                          compact
                          className="h-24 w-16 shrink-0"
                        />
                        <div className="min-w-0 flex-1 space-y-1">
                          <h4 className="font-display text-base font-semibold text-[#F5F2EB] truncate">
                            {movie.title}
                          </h4>
                          <div className="flex flex-wrap items-center gap-2 text-xs text-[#A8A095] font-mono tabular-nums">
                            <span>{movie.year}</span>
                            <span aria-hidden="true">·</span>
                            <span>{movie.runtimeMin}m</span>
                            <span aria-hidden="true">·</span>
                            <span>{movie.genres.slice(0, 2).join(', ')}</span>
                          </div>
                          <p className="text-xs text-[#A8A095] truncate">
                            {movie.vibes.join(' · ')}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setState((prev) => eliminatePlayerChoice(prev, key, movie.id))
                          }
                          aria-label={`Eliminate ${movie.title} for ${player.name}`}
                          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                            isEliminated
                              ? 'bg-[#2A2622] text-[#F5F2EB] hover:bg-[#36302B]'
                              : 'border border-red-900/60 bg-red-950/40 text-red-200 hover:bg-red-900/50'
                          }`}
                        >
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                          {isEliminated ? 'Undo' : 'Eliminate'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        </div>
      )}

      {/* Final Showdown */}
      {state.phase === 'showdown' && (
        <div className="mt-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#302B27] bg-[#1A1816] px-5 py-4">
            <div>
              <h2 className="font-display text-xl font-semibold text-[#F5F2EB]">
                Final Showdown ({allFinalists.length} Remaining)
              </h2>
              <p className="text-xs text-[#A8A095]">
                {state.player1.name} ({player1Remaining.length} left) &amp; {state.player2.name} ({player2Remaining.length} left) — eliminate until 1 remains, pick a winner directly, or spin the tie-breaker.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setState((prev) => spinFinalistTiebreaker(prev))}
              className="inline-flex items-center gap-2 rounded-lg bg-[#E08E36] px-4 py-2 text-sm font-semibold text-[#11100F] hover:bg-[#EA9E4A] transition-colors whitespace-nowrap shrink-0"
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              Spin Finalist Tie-Breaker
            </button>
          </div>

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {allFinalists.map((movie) => {
              const owner = player1Remaining.some((m) => m.id === movie.id)
                ? state.player1.name
                : state.player2.name;
              return (
                <div
                  key={movie.id}
                  className="flex flex-col justify-between rounded-xl border border-[#302B27] bg-[#1A1816] p-4 space-y-4"
                >
                  <div className="space-y-3">
                    <div className="text-xs font-mono text-[#E08E36]">{owner}&apos;s Finalist</div>
                    <MovieCoverArt movie={movie} className="aspect-[2/3] w-full" />
                    <div>
                      <h3 className="font-display text-base font-semibold text-[#F5F2EB] leading-snug">
                        {movie.title}
                      </h3>
                      <p className="mt-1 text-xs text-[#A8A095] font-mono tabular-nums">
                        {movie.year} · {movie.runtimeMin}m · {movie.format}
                      </p>
                      <p className="mt-1.5 text-xs text-[#A8A095] line-clamp-2">
                        {movie.genres.join(' · ')}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setState((prev) => crownRouletteWinner(prev, movie.id))}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#E08E36] px-3 py-2 text-xs font-semibold text-[#11100F] hover:bg-[#EA9E4A] transition-colors whitespace-nowrap"
                    >
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      Watch This
                    </button>
                    <button
                      type="button"
                      onClick={() => setState((prev) => toggleFinalElimination(prev, movie.id))}
                      aria-label={`Cut ${movie.title}`}
                      className="inline-flex items-center justify-center rounded-lg border border-[#302B27] bg-[#11100F] px-3 py-2 text-xs font-medium text-[#A8A095] hover:text-red-300 hover:border-red-900/60 transition-colors whitespace-nowrap"
                    >
                      Cut
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Winner Celebration */}
      {state.phase === 'winner' && state.winner && (
        <div className="mt-8 rounded-xl border border-[#E08E36]/40 bg-[#1A1816] p-6 sm:p-8">
          <div className="grid gap-8 md:grid-cols-[240px_1fr] items-center">
            <MovieCoverArt movie={state.winner} className="aspect-[2/3] w-full max-w-[240px] mx-auto" />
            <div className="space-y-4">
              <div className="inline-flex items-center gap-2 text-xs font-mono text-[#E08E36]">
                <Trophy className="h-4 w-4" aria-hidden="true" />
                TONIGHT&apos;S ROULETTE WINNER · {state.player1.name} &amp; {state.player2.name}
              </div>
              <h2 className="font-display text-3xl font-bold text-[#F5F2EB] text-balance">
                {state.winner.title}
              </h2>
              <div className="flex flex-wrap items-center gap-2 text-sm text-[#A8A095] font-mono tabular-nums">
                <span>{state.winner.year}</span>
                <span aria-hidden="true">·</span>
                <span>{state.winner.director}</span>
                <span aria-hidden="true">·</span>
                <span>{state.winner.runtimeMin} min</span>
                <span aria-hidden="true">·</span>
                <span>{state.winner.format}</span>
              </div>
              <p className="text-sm leading-relaxed text-[#D6CFC5] max-w-2xl">
                {state.winner.synopsis}
              </p>
              <div className="text-xs text-[#A8A095]">
                {state.winner.genres.join(' · ')} — {state.winner.vibes.join(' · ')}
              </div>
              <div className="flex flex-wrap gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => onInspectOnShelf(state.winner!)}
                  className="rounded-lg bg-[#E08E36] px-4 py-2 text-sm font-semibold text-[#11100F] hover:bg-[#EA9E4A] transition-colors whitespace-nowrap"
                >
                  Grab Off 3D Shelf
                </button>
                <button
                  type="button"
                  onClick={() => onToggleWatched(state.winner!.id)}
                  className="rounded-lg border border-[#302B27] bg-[#11100F] px-4 py-2 text-sm font-medium text-[#F5F2EB] hover:bg-[#23201D] transition-colors whitespace-nowrap"
                >
                  {state.winner.watched ? 'Marked as Watched' : 'Mark as Watched'}
                </button>
                <button
                  type="button"
                  onClick={handleSpin}
                  className="rounded-lg border border-[#302B27] bg-[#11100F] px-4 py-2 text-sm font-medium text-[#A8A095] hover:text-[#F5F2EB] transition-colors whitespace-nowrap"
                >
                  Re-Spin Both Players
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
