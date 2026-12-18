import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

const ai = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    })
  : null;

interface MovieLookupResult {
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

function inferVibesFromGenres(genres: string[], synopsis: string): string[] {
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

async function lookupFromImdb(title: string): Promise<MovieLookupResult[]> {
  const clean = title.trim();
  const firstAlnumMatch = clean.toLowerCase().match(/[a-z0-9]/);
  const firstChar = firstAlnumMatch ? firstAlnumMatch[0] : 'a';
  const url = `https://v3.sg.media-imdb.com/suggestion/${firstChar}/${encodeURIComponent(clean.toLowerCase())}.json`;

  const res = await fetch(url, {
    headers: { 'User-Agent': 'Mozilla/5.0 ShelfCut/1.0' },
    signal: AbortSignal.timeout(3000),
  });
  if (!res.ok) return [];

  const data = (await res.json()) as {
    d?: Array<{
      id?: string;
      l?: string;
      y?: number;
      s?: string;
      qid?: string;
      i?: { imageUrl?: string };
    }>;
  };

  return (data.d ?? [])
    .filter((item) => item.id?.startsWith('tt') && item.l && item.i?.imageUrl)
    .slice(0, 5)
    .map((item) => {
      const year = typeof item.y === 'number' && item.y > 1880 ? item.y : 2000;
      const coverUrl = item.i?.imageUrl?.replace(/\._V1_.*\.(jpg|jpeg|png)$/i, '._V1_UX380.jpg');
      const isTv = item.qid === 'tvSeries' || item.qid === 'tvMiniSeries';
      const genres = isTv ? ['TV Series', 'Drama'] : ['Drama'];
      return {
        title: item.l!,
        year,
        director: item.s ? `Featuring ${item.s}` : 'Unknown Director',
        genres,
        vibes: inferVibesFromGenres(genres, item.l!),
        runtimeMin: isTv ? 45 : 112,
        rating: 'NR',
        synopsis: item.s ? `${item.l} (${year}) — Starring ${item.s}.` : `${item.l} (${year}).`,
        coverUrl,
        source: 'IMDb Film Index',
      };
    });
}

async function lookupFromTvMaze(title: string): Promise<MovieLookupResult[]> {
  const url = `https://api.tvmaze.com/search/shows?q=${encodeURIComponent(title)}`;
  const res = await fetch(url, {
    headers: { 'User-Agent': 'ShelfCut/1.0' },
    signal: AbortSignal.timeout(2500),
  });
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
        vibes: inferVibesFromGenres(genres, synopsis),
        runtimeMin: show.averageRuntime || show.runtime || 45,
        rating: 'TV-14',
        synopsis,
        coverUrl: show.image?.original || show.image?.medium,
        source: 'TVMaze Index',
      };
    });
}

async function lookupFromTmdb(title: string): Promise<MovieLookupResult[]> {
  const apiKey = process.env.TMDB_API_KEY;
  if (!apiKey) return [];
  const url = `https://api.themoviedb.org/3/search/movie?api_key=${encodeURIComponent(
    apiKey
  )}&query=${encodeURIComponent(title)}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(2500) });
  if (!res.ok) return [];
  const data = (await res.json()) as {
    results?: Array<{
      title?: string;
      release_date?: string;
      overview?: string;
      poster_path?: string;
    }>;
  };
  return (data.results ?? [])
    .filter((m) => m.title)
    .slice(0, 4)
    .map((m) => {
      const year = m.release_date ? parseInt(m.release_date.slice(0, 4), 10) : 2000;
      return {
        title: m.title!,
        year: Number.isFinite(year) ? year : 2000,
        director: 'Unknown Director',
        genres: ['Drama'],
        vibes: inferVibesFromGenres(['Drama'], m.overview ?? ''),
        runtimeMin: 112,
        rating: 'NR',
        synopsis: (m.overview ?? '').slice(0, 320) || `${m.title} (${year}).`,
        coverUrl: m.poster_path ? `https://image.tmdb.org/t/p/w500${m.poster_path}` : undefined,
        source: 'TMDB Catalog',
      };
    });
}

async function lookupFromItunes(title: string): Promise<MovieLookupResult[]> {
  const url = `https://itunes.apple.com/search?term=${encodeURIComponent(title)}&entity=movie&limit=6`;
  const res = await fetch(url, {
    headers: { 'User-Agent': 'ShelfCut/1.0' },
    signal: AbortSignal.timeout(2500),
  });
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
        vibes: inferVibesFromGenres(genres, synopsis),
        runtimeMin,
        rating: item.contentAdvisoryRating || 'NR',
        synopsis: synopsis || `Feature film (${year}).`,
        coverUrl,
        source: 'iTunes Movie Catalog',
      };
    });
}

async function lookupFromWikipedia(title: string): Promise<MovieLookupResult | null> {
  const candidates = [`${title} (film)`, title, `${title} (TV series)`];
  for (const query of candidates) {
    const url = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(
      query.replace(/\s+/g, '_')
    )}`;
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': 'ShelfCut/1.0' },
        signal: AbortSignal.timeout(2500),
      });
      if (!res.ok) continue;
      const data = (await res.json()) as {
        title?: string;
        description?: string;
        extract?: string;
        thumbnail?: { source?: string };
        originalimage?: { source?: string };
      };
      const desc = (data.description ?? '').toLowerCase();
      if (
        query === title &&
        !desc.includes('film') &&
        !desc.includes('movie') &&
        !desc.includes('television') &&
        !desc.includes('series')
      ) {
        continue;
      }
      const rawDesc = data.description ?? '';
      const rawExtract = data.extract ?? '';
      const combinedLower = `${rawDesc} ${rawExtract}`.toLowerCase();

      const yearMatch = `${rawDesc} ${rawExtract}`.match(/\b(19\d{2}|20[0-2]\d)\b/);
      const year = yearMatch ? parseInt(yearMatch[1], 10) : 2000;
      const synopsis = rawExtract.slice(0, 320) || '';

      const dirMatch =
        rawExtract.match(/directed by ([A-Z][A-Za-zÀ-ÖØ-öø-ÿ'’.\- ]{2,45}?)(?:,|\.|;| and | starring| written)/i) ||
        rawDesc.match(/film by ([A-Z][A-Za-zÀ-ÖØ-öø-ÿ'’.\- ]{2,45})$/i);
      const director = dirMatch ? dirMatch[1].trim() : 'Unknown Director';

      const genres: string[] = [];
      if (combinedLower.includes('science fiction') || combinedLower.includes('sci-fi')) genres.push('Sci-Fi');
      if (combinedLower.includes('horror')) genres.push('Horror');
      if (combinedLower.includes('comedy')) genres.push('Comedy');
      if (combinedLower.includes('thriller') || combinedLower.includes('heist')) genres.push('Thriller');
      if (combinedLower.includes('action')) genres.push('Action');
      if (combinedLower.includes('adventure')) genres.push('Adventure');
      if (combinedLower.includes('animated') || combinedLower.includes('animation')) genres.push('Animation');
      if (combinedLower.includes('romance') || combinedLower.includes('romantic')) genres.push('Romance');
      if (combinedLower.includes('crime')) genres.push('Crime');
      if (genres.length === 0) genres.push('Drama');

      return {
        title: (data.title || title).replace(/\s*\((film|TV series)\)$/i, ''),
        year,
        director,
        genres: genres.slice(0, 3),
        vibes: inferVibesFromGenres(genres, synopsis),
        runtimeMin: 112,
        rating: 'NR',
        synopsis: synopsis || `Film entry for ${title}.`,
        coverUrl: data.thumbnail?.source || data.originalimage?.source,
        source: 'Wikipedia Film Index',
      };
    } catch {
      // Ignore individual Wikipedia lookup errors
    }
  }
  return null;
}

async function enrichWithGemini(title: string): Promise<Partial<MovieLookupResult> | null> {
  if (!ai) return null;
  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-4-hydrogen',
      input: `Provide accurate factual film metadata for the movie titled "${title}". Return concise JSON.`,
      store: false,
      generation_config: { thinking_level: 'low' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            year: { type: 'integer' },
            director: { type: 'string' },
            genres: { type: 'array', items: { type: 'string' } },
            vibes: { type: 'array', items: { type: 'string' } },
            runtimeMin: { type: 'integer' },
            rating: { type: 'string' },
            synopsis: { type: 'string' },
          },
          required: ['title', 'year', 'director', 'genres', 'vibes', 'runtimeMin', 'rating', 'synopsis'],
        },
      },
    });
    const raw = interaction.output_text?.trim();
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<MovieLookupResult>;
    return { ...parsed, source: 'Gemini Film Metadata' };
  } catch {
    return null;
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Movie metadata + cover lookup endpoint (IMDb + TMDB + iTunes + Wikipedia + TVMaze)
  app.get('/api/movies/lookup', async (req, res) => {
    const title = String(req.query.title ?? '').trim();
    if (!title) {
      res.status(400).json({ error: 'Query parameter "title" is required.' });
      return;
    }

    try {
      const [imdbResults, tmdbResults, itunesResults, wikiResult, tvResults] = await Promise.all([
        lookupFromImdb(title).catch(() => []),
        lookupFromTmdb(title).catch(() => []),
        lookupFromItunes(title).catch(() => []),
        lookupFromWikipedia(title).catch(() => null),
        lookupFromTvMaze(title).catch(() => []),
      ]);

      const merged: MovieLookupResult[] = [];
      const seen = new Set<string>();
      const pushUnique = (item: MovieLookupResult) => {
        const key = `${item.title.toLowerCase()}-${item.year}`;
        if (!seen.has(key)) {
          seen.add(key);
          merged.push(item);
        }
      };

      // Prefer rich metadata + IMDb/TMDB/iTunes poster artwork
      for (const item of [...tmdbResults, ...itunesResults, ...imdbResults, ...tvResults]) {
        pushUnique(item);
      }

      if (wikiResult) {
        if (merged[0]) {
          // Enrich top IMDb hit with Wikipedia's real director, synopsis, and genres
          if (merged[0].director === 'Unknown Director' || merged[0].director.startsWith('Featuring ')) {
            if (wikiResult.director && wikiResult.director !== 'Unknown Director') {
              merged[0].director = wikiResult.director;
            }
          }
          if (wikiResult.synopsis && merged[0].synopsis.length < wikiResult.synopsis.length) {
            merged[0].synopsis = wikiResult.synopsis;
          }
          if (merged[0].genres.length === 1 && merged[0].genres[0] === 'Drama' && wikiResult.genres.length > 0) {
            merged[0].genres = wikiResult.genres;
            merged[0].vibes = wikiResult.vibes;
          }
          if (!merged[0].coverUrl && wikiResult.coverUrl) {
            merged[0].coverUrl = wikiResult.coverUrl;
          }
        }
        pushUnique(wikiResult);
      }

      let results = merged.slice(0, 6);

      if (results.length === 0) {
        const geminiData = await enrichWithGemini(title);
        if (geminiData?.title) {
          results = [
            {
              title: geminiData.title,
              year: geminiData.year ?? 2000,
              director: geminiData.director ?? 'Unknown Director',
              genres: geminiData.genres?.length ? geminiData.genres : ['Drama'],
              vibes: geminiData.vibes?.length ? geminiData.vibes : ['Weekend Pick'],
              runtimeMin: geminiData.runtimeMin ?? 110,
              rating: geminiData.rating ?? 'NR',
              synopsis: geminiData.synopsis ?? `Film entry for ${title}.`,
              coverUrl: wikiResult?.coverUrl,
              source: geminiData.source ?? 'Movie Database',
            },
          ];
        }
      } else if (ai && results[0] && (results[0].director === 'Unknown Director' || results[0].director.startsWith('Featuring '))) {
        const geminiData = await Promise.race([
          enrichWithGemini(results[0].title),
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 2200)),
        ]);
        if (geminiData) {
          if (geminiData.director) results[0].director = geminiData.director;
          if (geminiData.runtimeMin) results[0].runtimeMin = geminiData.runtimeMin;
          if (geminiData.rating) results[0].rating = geminiData.rating;
          if (geminiData.genres?.length) results[0].genres = geminiData.genres;
          if (geminiData.vibes?.length) results[0].vibes = geminiData.vibes;
        }
      }

      res.json({ results });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Movie lookup failed';
      res.status(500).json({ error: message });
    }
  });

  // Safe image proxy so WebGL CanvasTextures can draw real poster covers without CORS taint
  app.get('/api/image-proxy', async (req, res) => {
    const rawUrl = String(req.query.url ?? '').trim();
    if (!rawUrl) {
      res.status(400).send('Missing url');
      return;
    }

    try {
      const parsed = new URL(rawUrl);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        res.status(400).send('Invalid protocol');
        return;
      }
      // Block private/loopback addresses
      const host = parsed.hostname.toLowerCase();
      if (
        host === 'localhost' ||
        host === '127.0.0.1' ||
        host === '0.0.0.0' ||
        host.startsWith('10.') ||
        host.startsWith('192.168.') ||
        host.startsWith('169.254.')
      ) {
        res.status(403).send('Forbidden host');
        return;
      }

      const upstream = await fetch(parsed.toString(), {
        headers: { 'User-Agent': 'ShelfCut/1.0' },
        signal: AbortSignal.timeout(8000),
      });

      if (!upstream.ok) {
        res.status(upstream.status).send('Upstream image fetch failed');
        return;
      }

      const contentType = upstream.headers.get('content-type') || 'image/jpeg';
      if (!contentType.startsWith('image/')) {
        res.status(415).send('Not an image');
        return;
      }

      const buf = Buffer.from(await upstream.arrayBuffer());
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.send(buf);
    } catch {
      res.status(502).send('Failed to proxy image');
    }
  });

  // Public Google Sheet CSV proxy (for sheets shared as "Anyone with link can view")
  app.get('/api/sheet-csv', async (req, res) => {
    const spreadsheetId = String(req.query.id ?? '').trim();
    const gid = String(req.query.gid ?? '0').trim();
    if (!/^[a-zA-Z0-9-_]{20,}$/.test(spreadsheetId)) {
      res.status(400).json({ error: 'Invalid Google Spreadsheet ID.' });
      return;
    }

    const csvUrl = `https://docs.google.com/spreadsheets/d/${encodeURIComponent(
      spreadsheetId
    )}/export?format=csv&gid=${encodeURIComponent(gid)}`;

    try {
      const upstream = await fetch(csvUrl, {
        headers: { 'User-Agent': 'ShelfCut/1.0' },
        signal: AbortSignal.timeout(8000),
      });

      if (!upstream.ok) {
        res.status(upstream.status).json({
          error:
            'Could not fetch public CSV. Make sure the Google Sheet is shared as "Anyone with the link" or sign in with Google above.',
        });
        return;
      }

      const text = await upstream.text();
      if (text.trim().startsWith('<!DOCTYPE') || text.includes('accounts.google.com')) {
        res.status(403).json({
          error:
            'This Google Sheet is private. Sign in with Google to read it directly, or set link sharing to "Anyone with the link".',
        });
        return;
      }

      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.send(text);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to fetch spreadsheet';
      res.status(502).json({ error: msg });
    }
  });

  // Serve prompt & future plans documents directly
  app.get('/PROMPT_AND_SPECS.txt', (_req, res) => {
    const docPath = path.resolve(__dirname, 'PROMPT_AND_SPECS.txt');
    if (fs.existsSync(docPath)) {
      res.sendFile(docPath);
    } else {
      res.status(404).send('Document not found');
    }
  });

  app.get('/FUTURE_PLANS_AND_LOG.txt', (_req, res) => {
    const docPath = path.resolve(__dirname, 'public', 'FUTURE_PLANS_AND_LOG.txt');
    if (fs.existsSync(docPath)) {
      res.sendFile(docPath);
    } else {
      res.status(404).send('Document not found');
    }
  });

  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ShelfCut server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
