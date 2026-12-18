import type { ActivityLogEntry } from './activityLog';
import { formatActivityLogText } from './activityLog';

export const ORIGINAL_USER_PROMPT = `im going to give you a google sheet with all my info, and will add future info of all the movies in my collection, i want you to build and app or local file, viewable on github maybe for anyone that creates a virutal 3d library that pulls dvd cover or titles from google images or imdb or some kind of database, so it can be webgl or and idnex file or whjatever, but it will have my movie collection organized on a virtual 3d shelf where you can hover over each mvoe to see details like a hand grabbing it off like hmmm maybe this one? and then also has a filter to search things, genres, years, vibes etc, but a rolutee where you can input two peoples names and each person can randomly generate (rng whoel collection) 3 choices, and then out of the 3 you elminate one fro meach person until you get two choice left and then pick which to watch btween the 3, then i want a bracket mode wher eit popular the list with 16-32 moivies, and you at home decide which movie goes to the next round to be the final pick to watch- liek cant decide what to watch here you go? and then as time goes on if i get a new movie i can just type in the movie to add to colelctipon and it all stores in a database like sheet or something?, but i alwaso want a text document of this prompt saved and wants for future prompts and isntruction`;

export const FOLLOW_UP_GITHUB_PROMPT = `okay but i want to export this for github to host a free site of this, tyo work on mobile and pc and to have all my films, and to save this in a log so do all that and the ngive me a text file of future plans and all discussed here as well`;

export const SAVED_PROMPT_DOCUMENT = `================================================================
SHELFCUT — SAVED PROMPT, DISCUSSION LOG & FUTURE PLANS
================================================================

1. ORIGINAL PROMPT (VERBATIM)
----------------------------------------------------------------
${ORIGINAL_USER_PROMPT}

2. FOLLOW-UP EXPORT, MOBILE/PC & LOG PROMPT (VERBATIM)
----------------------------------------------------------------
${FOLLOW_UP_GITHUB_PROMPT}

3. EVERYTHING DISCUSSED & IMPLEMENTED
----------------------------------------------------------------
[x] Cozy Book Nook 3D Library & Instanced WebGL Performance (Three.js — PC & Mobile)
    - Displays ALL bookcases simultaneously around a warm reading nook
      (hardwood plank floor, woven library rug, reading armchair & brass lamp).
    - Click any bookcase (or its brass range plaque) to glide right up to it,
      or return to Room View anytime.
    - Hovering (PC) or tapping (Mobile) any DVD spine slides & tilts
      the case forward off the shelf ("hand grabbing it to inspect"),
      revealing cover artwork, director, year, genres, vibes & synopsis.
    - Automatically sorted alphabetically (A-Z) with live custom sort modes
      (Z-A, Newest, Oldest, Highest Rated, Shortest, Genre, Unwatched) that
      rearrange all 670 films across every bookcase in real time.
    - Orbit, zoom, and touch controls (1-finger rotate, 2-finger pinch).

[x] Search & Multi-Facet Filter Bar
    - Search across title, director, year, notes, genres, and vibes.
    - Filter by Genre, Vibe, Decade/Year, and Watched Status.
    - Matching films stay illuminated on the 3D shelf while others dim.

[x] Two-Player Movie Roulette & Elimination Mode
    - Enter two names -> RNG draws 3 movies each -> each person eliminates
      1 choice (2 left each) -> Final Showdown or tie-breaker spin.

[x] 16-32 Movie Tournament Bracket ("Can't decide what to watch?")
    - Generates a 16- or 32-film single-elimination bracket with head-to-head
      matchup arena and full tournament tree until a champion is crowned.

[x] Complete 670-Title Personal Film & Series Library + Real Covers
    - Imported all 670 movies & TV series from your spreadsheet (with
      banner-row & duration parsing like "2h 9m" and "43m/episode").
    - Pre-enriched 100% of titles with real DVD/poster covers & metadata
      from IMDb, Wikipedia, and TVMaze (works offline/static on GitHub!).
    - Powered by GPU InstancedMesh + Spine Texture Atlases so all 670+
      cases render smoothly at high framerates on Mobile & PC.

[x] Quick Add Movie with Real IMDb / TMDB / Wikipedia / TVMaze Lookup
    - Works both with the Express backend (IMDb + Wikipedia + TVMaze +
      iTunes + optional TMDB_API_KEY) AND statically on GitHub Pages.
    - Saves locally and optionally appends a row to Google Sheets.

[x] Free GitHub Pages Hosting + All-Devices Film Sync
    - Configured Vite relative asset paths (base: './') + GitHub Actions
      auto-deploy workflow (.github/workflows/deploy.yml).
    - All 670 titles ship in public/collection.json for instant Mobile & PC
      loading, plus 1-click export & shareable ?sheet=SPREADSHEET_ID links.

[x] Persistent Session & Activity Log
    - Tracks movies added, watched toggles, Google Sheet syncs, exports,
      Roulette winners, and Bracket champions with timestamps.

4. HOW TO HOST FREE ON GITHUB PAGES (STEP-BY-STEP)
----------------------------------------------------------------
1. Export your films: Open "Google Sheets" -> click "Export collection.json"
   and save it as public/collection.json in your repository (or keep a
   public Google Sheet link with ?sheet=YOUR_SHEET_ID).
2. Push to GitHub using the GitHub button or git push to branch "main".
3. On GitHub, go to Settings -> Pages -> Source: select "GitHub Actions".
4. GitHub builds & hosts your site free at:
   https://<your-username>.github.io/<your-repo-name>/
   Open that URL on both your phone and PC!

5. RECOMMENDED GOOGLE SHEET COLUMNS
----------------------------------------------------------------
Row 1 Headers:
Title | Year | Director | Genres | Vibes | Runtime (min) | Rating | Format | Watched | Score | Shelf Location | Cover URL | Synopsis | Notes | Added At

Tips:
- Separate multiple Genres or Vibes with commas (e.g., "Sci-Fi, Mystery").
- Custom column names like "Movie", "Genre", "Mood", or "Poster" are
  mapped automatically.

6. FUTURE PLANS & COPY-PASTE PROMPTS FOR NEXT FEATURES
----------------------------------------------------------------
Plan A — Multi-Room Themes & Custom Shelf Finishes:
  "Add room themes to ShelfCut (Mid-Century Walnut, Video Store Neon,
  Minimalist Oak) with adjustable cases-per-row and drag-and-drop spine
  reordering saved back to my Google Sheet."

Plan B — Watch History & Couple Stats Tab:
  "Log every Roulette winner and Bracket champion into a dedicated 'Watch
  History' tab in my Google Sheet, and add a Stats view showing total
  movies watched, favorite genres, and win streaks."

Plan C — Phone Camera UPC Barcode Scanner & Letterboxd Importer:
  "Add a mobile camera DVD/Blu-ray UPC barcode scanner to auto-add discs
  in seconds, plus a Letterboxd CSV importer that tags vibes automatically."

Plan D — Installable Offline PWA + Custom Poster Upload:
  "Turn ShelfCut into an installable Progressive Web App (PWA) for iOS
  and Android home screens, and allow uploading custom box-art photos
  for rare/out-of-print editions."

Plan E — Friend Watch-Party Voting Link:
  "Add a shareable watch-party poll link where friends can vote on a 4-film
  shortlist or an 8-film mini-bracket from their phones in real time."
================================================================
`;

export function buildCompletePlansAndLogDocument(
  logEntries: ActivityLogEntry[],
  movieCount: number,
  connectedSheetLabel?: string
): string {
  const logSection = formatActivityLogText(logEntries);
  return `${SAVED_PROMPT_DOCUMENT}
7. LIVE COLLECTION SNAPSHOT & ACTIVITY LOG
----------------------------------------------------------------
Generated: ${new Date().toISOString()}
Movies Currently in ShelfCut: ${movieCount}
Google Sheet Connection: ${connectedSheetLabel || 'Local / Exported Collection'}

${logSection}
================================================================
`;
}
