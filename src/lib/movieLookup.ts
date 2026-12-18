export interface MovieLookupCandidate {
  title: string;
  year: number;
  director: string;
  genres: string[];
  vibes: string[];
  runtimeMin: number;
  rating: string;
  synopsis: string;
  coverUrl?: string;
  source: string;
}

function inferClientVibes(genres: string[], synopsis: string): string[] {
  const joined = `${genres.join(' ')} ${synopsis}`.toLowerCase();
  const vibes: string[] = [];
  if (joined.includes('sci-fi') || joined.includes('space') || joined.includes('future')) {
    vibes.push('Mind-Bending', 'Visual Feast');
  }
  if (joined.includes('horror') || joined.includes('thriller') || joined.includes('murder')) {
    vibes.push('Edge of Seat', 'Slow Burn Thriller');
  }
  if (joined.includes('romance') || joined.includes('love')) {
    vibes.push('Date Night', 'Emotional');
  }
  if (joined.includes('comedy') || joined.includes('animation') || joined.includes('family')) {
    vibes.push('Crowd Pleaser', 'Cozy Late Night');
  }
  if (joined.includes('action') || joined.includes('adventure')) {
    vibes.push('Adrenaline Rush');
  }
  if (vibes.length === 0) {
    vibes.push('Late Night Immersion', 'Weekend Pick');
  }
  return Array.from(new Set(vibes)).slice(0, 3);
}

function inferGenresFromText(text: string): string[] {
  const combinedLower = text.toLowerCase();
  const genres: string[] = [];
  if (combinedLower.includes('science fiction') || combinedLower.includes('sci-fi')) genres.push('Sci-Fi');
  if (combinedLower.includes('horror')) genres.push('Horror');
  if (combinedLower.includes('comedy')) genres.push('Comedy');
  if (combinedLower.includes('thriller') || combinedLower.includes('heist')) genres.push('Thriller');
  if (combinedLower.includes('action')) genres.push('Action');
  if (combinedLower.includes('adventure')) genres.push('Adventure');
  if (combinedLower.includes('animated') || combinedLower.includes('animation')) genres.push('Animation');
  if (combinedLower.includes('romance') || combinedLower.includes('romantic')) genres.push('Romance');
  if (combinedLower.includes('fantasy')) genres.push('Fantasy');
  if (combinedLower.includes('crime') || combinedLower.includes('gangster')) genres.push('Crime');
  if (combinedLower.includes('mystery')) genres.push('Mystery');
  if (combinedLower.includes('biography') || combinedLower.includes('biographical')) genres.push('Biography');
  if (genres.length === 0) genres.push('Drama');
  return genres.slice(0, 3);
}

function extractDirectorFromExtract(rawDesc: string, rawExtract: string): string {
  const dirMatch =
    rawExtract.match(/directed by ([A-Z][A-Za-zÀ-ÖØ-öø-ÿ'’.\- ]{2,45}?)(?:,|\.|;| and | starring| written)/i) ||
    rawExtract.match(/directed,?\s+written,?\s+(?:and\s+)?produced\s+by\s+([A-Z][A-Za-zÀ-ÖØ-öø-ÿ'’.\- ]{2,45}?)(?:,|\.|;)/i) ||
    rawDesc.match(/film by ([A-Z][A-Za-zÀ-ÖØ-öø-ÿ'’.\- ]{2,45})$/i);
  return dirMatch ? dirMatch[1].trim() : 'Unknown Director';
}

/**
 * IMDb's legacy JSONP suggest endpoint handles at most 1 underscore cleanly
 * (e.g. `the_matrix` -> `imdb$the_matrix(...)`, whereas 2+ underscores get `%20`).
 * Taking the first 2 meaningful words ensures a valid callback identifier on static GitHub Pages.
 */
export function buildImdbJsonpSlug(query: string): string {
  const tokens = query
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (tokens.length === 0) return 'a';
  if (tokens.length === 1) return tokens[0];
  return `${tokens[0]}_${tokens[1]}`;
}

export function scoreTitleMatch(candidateTitle: string, fullQuery: string): number {
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
  const cNorm = norm(candidateTitle);
  const qNorm = norm(fullQuery);
  if (!cNorm || !qNorm) return 0;
  if (cNorm === qNorm) return 100;
  if (cNorm.startsWith(qNorm) || qNorm.startsWith(cNorm)) return 75;
  if (cNorm.includes(qNorm) || qNorm.includes(cNorm)) return 55;
  const qWords = fullQuery.toLowerCase().split(/\s+/).filter((w) => w.length > 2);
  const hits = qWords.filter((w) => candidateTitle.toLowerCase().includes(w)).length;
  return hits * 15;
}

async function lookupImdbJsonpDirect(title: string): Promise<MovieLookupCandidate[]> {
  if (typeof document === 'undefined' || typeof window === 'undefined') return [];

  const slug = buildImdbJsonpSlug(title);
  const firstChar = slug[0] || 'a';
  const callbackName = `imdb$${slug}`;
  const url = `https://v2.sg.media-imdb.com/suggests/${firstChar}/${encodeURIComponent(slug)}.json`;

  return new Promise((resolve) => {
    const win = window as unknown as Record<string, unknown>;
    const prevCallback = win[callbackName];
    let settled = false;
    const script = document.createElement('script');

    const cleanup = () => {
      if (prevCallback === undefined) {
        delete win[callbackName];
      } else {
        win[callbackName] = prevCallback;
      }
      script.remove();
    };

    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve([]);
    }, 3500);

    win[callbackName] = (payload: {
      d?: Array<{
        id?: string;
        l?: string;
        y?: number;
        s?: string;
        q?: string;
        i?: [string, number?, number?];
      }>;
    }) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      cleanup();

      const items = (payload?.d ?? [])
        .filter((item) => item.id?.startsWith('tt') && item.l && item.i?.[0])
        .sort((a, b) => scoreTitleMatch(b.l!, title) - scoreTitleMatch(a.l!, title))
        .slice(0, 5)
        .map((item) => {
          const year = typeof item.y === 'number' && item.y > 1880 ? item.y : 2000;
          const coverUrl = item.i?.[0]?.replace(/\._V1_.*\.(jpg|jpeg|png)$/i, '._V1_UX380.jpg');
          const isTv = (item.q ?? '').toLowerCase().includes('tv series');
          const genres = isTv ? ['TV Series', 'Drama'] : ['Drama'];
          return {
            title: item.l!,
            year,
            director: item.s ? `Featuring ${item.s}` : 'Unknown Director',
            genres,
            vibes: inferClientVibes(genres, item.l!),
            runtimeMin: isTv ? 45 : 112,
            rating: 'NR',
            synopsis: item.s ? `${item.l} (${year}) — Starring ${item.s}.` : `${item.l} (${year}).`,
            coverUrl,
            source: 'IMDb Film Index',
          };
        });

      resolve(items);
    };

    script.src = url;
    script.async = true;
    script.onerror = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      cleanup();
      resolve([]);
    };

    document.head.appendChild(script);
  });
}

async function lookupWikipediaSearchDirect(title: string): Promise<MovieLookupCandidate[]> {
  try {
    const url =
      `https://en.wikipedia.org/w/api.php?action=query&generator=search` +
      `&gsrsearch=${encodeURIComponent(`${title} film`)}&gsrlimit=6` +
      `&prop=pageimages|extracts|description&exintro=1&explaintext=1&exchars=360` +
      `&piprop=thumbnail&pithumbsize=500&format=json&origin=*`;

    const res = await fetch(url, { signal: AbortSignal.timeout(3500) });
    if (!res.ok) return [];
    const data = (await res.json()) as {
      query?: {
        pages?: Record<
          string,
          {
            index?: number;
            title?: string;
            description?: string;
            extract?: string;
            thumbnail?: { source?: string };
          }
        >;
      };
    };

    const pages = Object.values(data.query?.pages ?? {}).sort(
      (a, b) => (a.index ?? 99) - (b.index ?? 99)
    );

    const results: MovieLookupCandidate[] = [];
    for (const page of pages) {
      if (!page.title) continue;
      const rawDesc = page.description ?? '';
      const rawExtract = page.extract ?? '';
      const lead = `${rawDesc} ${rawExtract.slice(0, 220)}`;
      const leadLower = lead.toLowerCase();

      if (
        /\b(?:fictional character|superhero|comic book character|video game|soundtrack album|studio album)\b/i.test(
          rawDesc
        ) ||
        /\bis a (?:fictional|marvel comics|dc comics|comic book)\b/i.test(rawExtract.slice(0, 180))
      ) {
        continue;
      }

      if (
        !leadLower.includes('film') &&
        !leadLower.includes('movie') &&
        !leadLower.includes('animated') &&
        !leadLower.includes('television') &&
        !leadLower.includes('directed by')
      ) {
        continue;
      }

      const yearFromTitle = page.title.match(/\((\d{4})\s+(?:film|TV series)/i);
      const yearMatch = yearFromTitle || `${rawDesc} ${rawExtract}`.match(/\b(19\d{2}|20[0-2]\d)\b/);
      const year = yearMatch ? parseInt(yearMatch[1], 10) : 2000;
      const genres = inferGenresFromText(`${rawDesc} ${rawExtract}`);
      const synopsis = rawExtract.slice(0, 320).trim();

      results.push({
        title: page.title.replace(/\s*\((?:[0-9]{4}\s+)?(?:film|TV series|miniseries)\)$/i, ''),
        year,
        director: extractDirectorFromExtract(rawDesc, rawExtract),
        genres,
        vibes: inferClientVibes(genres, synopsis),
        runtimeMin: 112,
        rating: 'NR',
        synopsis: synopsis || `Film entry for ${page.title}.`,
        coverUrl: page.thumbnail?.source,
        source: 'Wikipedia Film Index',
      });
    }
    return results.slice(0, 4);
  } catch {
    return [];
  }
}

async function lookupItunesDirect(title: string): Promise<MovieLookupCandidate[]> {
  try {
    const url = `https://itunes.apple.com/search?term=${encodeURIComponent(
      title
    )}&entity=movie&limit=6`;
    const res = await fetch(url, { signal: AbortSignal.timeout(3000) });
    if (!res.ok) return [];
    const data = (await res.json()) as {
      results?: Array<{
        trackName?: string;
        releaseDate?: string;
        artistName?: string;
        primaryGenreName?: string;
        trackTimeMillis?: number;
        contentAdvisoryRating?: string;
        longDescription?: string;
        shortDescription?: string;
        artworkUrl100?: string;
      }>;
    };
    return (data.results ?? [])
      .filter((item) => item.trackName)
      .map((item) => {
        const year = item.releaseDate ? new Date(item.releaseDate).getUTCFullYear() : 2000;
        const runtimeMin = item.trackTimeMillis
          ? Math.max(40, Math.round(item.trackTimeMillis / 60000))
          : 110;
        const genres = item.primaryGenreName ? [item.primaryGenreName] : ['Drama'];
        const synopsis = item.longDescription || item.shortDescription || '';
        const coverUrl = item.artworkUrl100
          ? item.artworkUrl100.replace(/100x100bb\.(jpg|png)/i, '600x600bb.$1')
          : undefined;
        return {
          title: item.trackName!,
          year: Number.isFinite(year) ? year : 2000,
          director: item.artistName || 'Unknown Director',
          genres,
          vibes: inferClientVibes(genres, synopsis),
          runtimeMin,
          rating: item.contentAdvisoryRating || 'NR',
          synopsis: synopsis || `Feature film (${year}).`,
          coverUrl,
          source: 'iTunes Movie Catalog',
        };
      });
  } catch {
    return [];
  }
}

async function lookupTvMazeDirect(title: string): Promise<MovieLookupCandidate[]> {
  try {
    const url = `https://api.tvmaze.com/search/shows?q=${encodeURIComponent(title)}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(3000) });
    if (!res.ok) return [];
    const data = (await res.json()) as Array<{
      show?: {
        name?: string;
        premiered?: string;
        averageRuntime?: number;
        runtime?: number;
        genres?: string[];
        summary?: string;
        image?: { medium?: string; original?: string };
      };
    }>;

    return data
      .map((entry) => entry.show)
      .filter((show): show is NonNullable<typeof show> => Boolean(show?.name))
      .slice(0, 3)
      .map((show) => {
        const year = show.premiered ? parseInt(show.premiered.slice(0, 4), 10) : 2000;
        const genres = show.genres?.length ? show.genres.slice(0, 3) : ['Drama'];
        const synopsis = show.summary
          ? show.summary.replace(/<[^>]+>/g, '').trim().slice(0, 320)
          : `${show.name} series entry.`;
        return {
          title: show.name!,
          year: Number.isFinite(year) ? year : 2000,
          director: 'TV Series',
          genres,
          vibes: inferClientVibes(genres, synopsis),
          runtimeMin: show.averageRuntime || show.runtime || 45,
          rating: 'TV-14',
          synopsis,
          coverUrl: show.image?.original || show.image?.medium,
          source: 'TVMaze Index',
        };
      });
  } catch {
    return [];
  }
}

export async function lookupMoviesDirectStatic(title: string): Promise<MovieLookupCandidate[]> {
  const [imdbResults, wikiResults, itunesResults, tvResults] = await Promise.all([
    lookupImdbJsonpDirect(title),
    lookupWikipediaSearchDirect(title),
    lookupItunesDirect(title),
    lookupTvMazeDirect(title),
  ]);

  const combined: MovieLookupCandidate[] = [];
  const seen = new Set<string>();
  const pushUnique = (item: MovieLookupCandidate) => {
    const key = `${item.title.toLowerCase()}-${item.year}`;
    if (!seen.has(key)) {
      seen.add(key);
      combined.push(item);
    }
  };

  for (const item of [...itunesResults, ...imdbResults, ...wikiResults, ...tvResults]) {
    pushUnique(item);
  }

  // Enrich top results with Wikipedia's real director, genres, and synopsis
  if (wikiResults.length > 0) {
    for (const item of combined.slice(0, 4)) {
      const scoredWiki = wikiResults
        .map((w) => ({
          w,
          score:
            scoreTitleMatch(w.title, item.title) +
            (Math.abs(w.year - item.year) <= 1 ? 80 : 0) +
            (w.director !== 'Unknown Director' ? 20 : 0),
        }))
        .sort((a, b) => b.score - a.score);

      const best = scoredWiki[0];
      if (!best || best.score < 70) continue;
      const matchingWiki = best.w;

      if (
        (item.director === 'Unknown Director' || item.director.startsWith('Featuring ')) &&
        matchingWiki.director !== 'Unknown Director'
      ) {
        item.director = matchingWiki.director;
      }
      if (matchingWiki.synopsis.length > item.synopsis.length) {
        item.synopsis = matchingWiki.synopsis;
      }
      if (item.genres.length === 1 && item.genres[0] === 'Drama' && matchingWiki.genres.length > 0) {
        item.genres = matchingWiki.genres;
        item.vibes = matchingWiki.vibes;
      }
      if (!item.coverUrl && matchingWiki.coverUrl) {
        item.coverUrl = matchingWiki.coverUrl;
      }
    }
  }

  return combined.slice(0, 6);
}

export async function lookupMoviesClient(title: string): Promise<MovieLookupCandidate[]> {
  const isStaticHost =
    typeof window !== 'undefined' &&
    (window.location.hostname.endsWith('github.io') || window.location.protocol === 'file:');

  // 1. Try local/Express backend route first when running full-stack (IMDb + Wikipedia + TVMaze + iTunes)
  if (!isStaticHost) {
    try {
      const res = await fetch(`/api/movies/lookup?title=${encodeURIComponent(title)}`);
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('application/json')) {
        const data = (await res.json()) as { results?: MovieLookupCandidate[] };
        if (Array.isArray(data.results) && data.results.length > 0) {
          return data.results;
        }
      }
    } catch {
      // Fall back to direct browser lookup for static GitHub Pages builds
    }
  }

  // 2. Direct static-site browser lookup (IMDb JSONP + Wikipedia Fuzzy Search + iTunes + TVMaze)
  return lookupMoviesDirectStatic(title);
}
