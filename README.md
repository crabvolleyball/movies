# ShelfCut — Virtual 3D DVD Library

ShelfCut is an interactive 3D WebGL DVD/Blu-ray shelf for browsing your physical movie collection on both **PC** and **Mobile**, synced with **Google Sheets** and ready to host for free on **GitHub Pages**.

## Features

- **3D Virtual Bookshelf (WebGL / Three.js)**: Multi-tier walnut cabinet where hovering or tapping any spine slides and angles the DVD case off the shelf to inspect its cover and details.
- **Search & Multi-Facet Filter**: Search titles, directors, years, notes, and vibes; filter by genre, vibe, decade, format, and watched status.
- **Two-Player Movie Roulette**: Enter two names, spin 3 random picks each, eliminate 1 per player down to 2 each, and narrow down or spin the tie-breaker.
- **16–32 Movie Tournament Bracket**: Populate a 16- or 32-film single-elimination bracket to pick tonight's watch.
- **Quick Add Movie (Auto-Search Any Title)**: Type any movie or series title and ShelfCut automatically searches IMDb, Wikipedia, TVMaze, and iTunes directly in your browser (even on static GitHub Pages) to fill in DVD cover art, director, year, genres, vibes, and synopsis—then saves locally or appends to Google Sheets.
- **Session & Activity Log + Future Plans Document**: Built-in log viewer and `.txt` export (`FUTURE_PLANS_AND_LOG.txt` and `PROMPT_AND_SPECS.txt`).

---

## Moving ShelfCut to Your GitHub Account (Including From Another Browser)

1. **Option 1 — Open This Project in Your GitHub Browser**:
   - Copy your AI Studio project URL (or use **Share**) and open it in the browser where your GitHub account is already logged in.
   - Click the **GitHub** button in AI Studio's top bar to push the full repository (including all 670 films and `.github/workflows/deploy.yml`) straight into your GitHub account.
2. **Option 2 — Download ZIP & Upload/Push**:
   - In AI Studio's top-right menu, click **Download app** to save the `.zip`.
   - Unzip it and upload/push the files to a new or existing GitHub repository in your other browser (`git init && git add . && git commit -m "ShelfCut 3D Library" && git push`).
3. **Turn On Free GitHub Pages Hosting**:
   - In your GitHub repo, go to **Settings -> Pages**.
   - Under **Build and deployment -> Source**, select **GitHub Actions**.
   - GitHub automatically builds and publishes your live mobile + PC site at:
     `https://<your-github-username>.github.io/<your-repo-name>/`

---

## All 670 Films + Optional Live Google Sheet Link

All 670 titles from your collection (with pre-fetched IMDb/TVMaze/Wikipedia covers) are already bundled in `public/collection.json` so your GitHub Pages site works immediately on every phone and computer.

If you also want your live site to pull updates from a Google Sheet link:
1. Share your Google Sheet as **Anyone with the link can view**.
2. Paste that link into **Google Sheets -> Import Public Sheet**, or append `?sheet=YOUR_SPREADSHEET_ID` to your GitHub Pages URL and bookmark it on mobile & PC.

---

## Local Development

```bash
npm install
npm run dev
```

Run unit tests and typecheck:

```bash
npx tsx --test src/lib/*.test.ts
npm run lint
npm run build
```
