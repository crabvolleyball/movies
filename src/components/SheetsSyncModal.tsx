import { useState } from 'react';
import { Check, Download, FileJson, FileSpreadsheet, Link2, LogOut, RefreshCw, Upload, X } from 'lucide-react';
import type { User } from 'firebase/auth';
import type { Movie, SheetConnection } from '../types/movie';
import type { ActivityCategory } from '../lib/activityLog';
import {
  createMovieSpreadsheet,
  extractGid,
  extractSpreadsheetId,
  fetchSpreadsheetMetadata,
  moviesToCsv,
  parseDelimitedText,
  readSheetRows,
  rowsToMovies,
} from '../lib/sheets';

interface SheetsSyncModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: User | null;
  accessToken: string | null;
  isSigningIn: boolean;
  authNotice: string | null;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  movies: Movie[];
  sheetConnection: SheetConnection | null;
  onConnectSheet: (conn: SheetConnection) => void;
  onReplaceMovies: (movies: Movie[]) => void;
  onMergeMovies: (movies: Movie[]) => void;
  onResetToStarter: () => void;
  onLogEvent?: (category: ActivityCategory, summary: string) => void;
}

export function SheetsSyncModal({
  isOpen,
  onClose,
  user,
  accessToken,
  isSigningIn,
  authNotice,
  onSignIn,
  onSignOut,
  movies,
  sheetConnection,
  onConnectSheet,
  onReplaceMovies,
  onMergeMovies,
  onResetToStarter,
  onLogEvent,
}: SheetsSyncModalProps) {
  const [sheetUrlInput, setSheetUrlInput] = useState(
    sheetConnection?.spreadsheetId
      ? `https://docs.google.com/spreadsheets/d/${sheetConnection.spreadsheetId}/edit`
      : ''
  );
  const [availableTabs, setAvailableTabs] = useState<string[]>(
    sheetConnection?.availableSheets ?? []
  );
  const [selectedTab, setSelectedTab] = useState(sheetConnection?.sheetName ?? '');
  const [loadedMeta, setLoadedMeta] = useState<{ id: string; title: string } | null>(
    sheetConnection
      ? { id: sheetConnection.spreadsheetId, title: sheetConnection.spreadsheetTitle }
      : null
  );
  const [newSheetTitle, setNewSheetTitle] = useState('My Movie & DVD Collection');
  const [pasteCsv, setPasteCsv] = useState('');
  const [busyMessage, setBusyMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Explicit confirmation dialog state before mutating/replacing data
  const [pendingAction, setPendingAction] = useState<{
    title: string;
    description: string;
    confirmLabel: string;
    run: () => Promise<void>;
  } | null>(null);

  if (!isOpen) return null;

  const handleInspectSheet = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    const id = extractSpreadsheetId(sheetUrlInput);
    if (!id) {
      setErrorMsg('Please paste a valid Google Sheets URL or Spreadsheet ID.');
      return;
    }
    if (!accessToken) {
      setErrorMsg('Sign in with Google above to access private Google Sheets, or use Public CSV Import below.');
      return;
    }

    setBusyMessage('Loading spreadsheet tabs...');
    try {
      const meta = await fetchSpreadsheetMetadata(id, accessToken);
      setLoadedMeta({ id, title: meta.title });
      setAvailableTabs(meta.sheetNames);
      setSelectedTab(meta.sheetNames[0] ?? '');
      setStatusMsg(`Found "${meta.title}" with ${meta.sheetNames.length} tab(s).`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to inspect spreadsheet.');
    } finally {
      setBusyMessage(null);
    }
  };

  const handlePullFromSheet = (mode: 'replace' | 'merge') => {
    if (!loadedMeta || !selectedTab || !accessToken) return;
    setPendingAction({
      title:
        mode === 'replace'
          ? `Replace local library with "${loadedMeta.title}" (${selectedTab})?`
          : `Merge rows from "${loadedMeta.title}" (${selectedTab})?`,
      description:
        mode === 'replace'
          ? `This will read rows from tab "${selectedTab}" and replace your current ${movies.length} shelf items with the spreadsheet contents.`
          : `This will read rows from tab "${selectedTab}" and add any new titles to your existing ${movies.length} shelf items.`,
      confirmLabel: mode === 'replace' ? 'Replace Shelf' : 'Merge Titles',
      run: async () => {
        setBusyMessage('Reading movies from Google Sheet...');
        const rows = await readSheetRows(loadedMeta.id, selectedTab, accessToken);
        const imported = rowsToMovies(rows);
        if (imported.length === 0) {
          throw new Error('No movie rows were found in that tab. Make sure Row 1 has a Title column.');
        }
        if (mode === 'replace') {
          onReplaceMovies(imported);
        } else {
          onMergeMovies(imported);
        }
        onConnectSheet({
          spreadsheetId: loadedMeta.id,
          spreadsheetTitle: loadedMeta.title,
          sheetName: selectedTab,
          availableSheets: availableTabs,
          lastSyncedAt: new Date().toISOString(),
          rowCount: imported.length,
        });
        onLogEvent?.('sheet', `${mode === 'replace' ? 'Synced' : 'Merged'} ${imported.length} films from Google Sheet "${loadedMeta.title} / ${selectedTab}".`);
        setStatusMsg(`Synced ${imported.length} movies from "${loadedMeta.title} / ${selectedTab}".`);
      },
    });
  };

  const handleCreateNewSheet = () => {
    if (!accessToken) return;
    const cleanTitle = newSheetTitle.trim() || 'My Movie Collection';
    setPendingAction({
      title: `Create new Google Sheet "${cleanTitle}"?`,
      description: `This will create a new Google Spreadsheet in your Google account populated with all ${movies.length} movies currently on your shelf.`,
      confirmLabel: 'Create Google Sheet',
      run: async () => {
        setBusyMessage('Creating formatted Google Sheet...');
        const created = await createMovieSpreadsheet(cleanTitle, movies, accessToken);
        setLoadedMeta({ id: created.spreadsheetId, title: created.spreadsheetTitle });
        setAvailableTabs([created.sheetName]);
        setSelectedTab(created.sheetName);
        setSheetUrlInput(
          `https://docs.google.com/spreadsheets/d/${created.spreadsheetId}/edit`
        );
        onConnectSheet({
          spreadsheetId: created.spreadsheetId,
          spreadsheetTitle: created.spreadsheetTitle,
          sheetName: created.sheetName,
          availableSheets: [created.sheetName],
          lastSyncedAt: new Date().toISOString(),
          rowCount: movies.length,
        });
        onLogEvent?.('sheet', `Created new Google Sheet "${created.spreadsheetTitle}" with ${movies.length} films.`);
        setStatusMsg(`Created "${created.spreadsheetTitle}" and connected it for future movie additions.`);
      },
    });
  };

  const handlePublicCsvImport = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    const id = extractSpreadsheetId(sheetUrlInput);
    if (!id) {
      setErrorMsg('Paste a Google Sheet URL shared as "Anyone with the link" to import publicly.');
      return;
    }
    const gid = extractGid(sheetUrlInput) ?? '0';
    setBusyMessage('Fetching public Google Sheet CSV...');
    try {
      let csvText = '';
      // Try Express proxy first; fall back to direct Google gviz CSV endpoint for GitHub Pages static sites
      try {
        const res = await fetch(
          `/api/sheet-csv?id=${encodeURIComponent(id)}&gid=${encodeURIComponent(gid)}`
        );
        const contentType = res.headers.get('content-type') || '';
        if (res.ok && contentType.includes('text/csv')) {
          csvText = await res.text();
        } else if (!res.ok && res.status !== 404) {
          const errData = await res.json().catch(() => ({}));
          if (errData.error) throw new Error(errData.error);
        }
      } catch (innerErr) {
        if (innerErr instanceof Error && innerErr.message.includes('private')) {
          throw innerErr;
        }
      }

      if (!csvText) {
        const directRes = await fetch(
          `https://docs.google.com/spreadsheets/d/${encodeURIComponent(
            id
          )}/gviz/tq?tqx=out:csv&gid=${encodeURIComponent(gid)}`
        );
        if (!directRes.ok) {
          throw new Error(
            'Could not fetch public sheet. Make sure sharing is set to "Anyone with the link can view".'
          );
        }
        csvText = await directRes.text();
      }

      if (csvText.trim().startsWith('<!DOCTYPE') || csvText.includes('accounts.google.com')) {
        throw new Error(
          'This Google Sheet is private. Sign in with Google above or set link sharing to "Anyone with the link".'
        );
      }

      const imported = rowsToMovies(parseDelimitedText(csvText));
      if (imported.length === 0) {
        throw new Error('No movie rows found in the public sheet.');
      }
      try {
        localStorage.setItem('shelfcut_public_sheet_v1', JSON.stringify({ id, gid }));
      } catch {
        // Ignore storage quota errors
      }
      onReplaceMovies(imported);
      onLogEvent?.('sheet', `Imported ${imported.length} films from public Google Sheet (${id}).`);
      setStatusMsg(`Imported ${imported.length} movies and saved link for auto-sync.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Public sheet import failed.');
    } finally {
      setBusyMessage(null);
    }
  };

  const handlePasteImport = () => {
    setErrorMsg(null);
    const rows = parseDelimitedText(pasteCsv);
    const imported = rowsToMovies(rows);
    if (imported.length === 0) {
      setErrorMsg('Could not parse any movies from the pasted CSV/TSV text.');
      return;
    }
    onMergeMovies(imported);
    onLogEvent?.('sheet', `Merged ${imported.length} films from pasted rows.`);
    setPasteCsv('');
    setStatusMsg(`Merged ${imported.length} movies from pasted rows.`);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    let imported: Movie[] = [];
    if (file.name.toLowerCase().endsWith('.json')) {
      try {
        const parsed = JSON.parse(text) as Movie[];
        if (Array.isArray(parsed)) {
          imported = parsed.filter((m) => m && typeof m.title === 'string' && m.title.trim());
        }
      } catch {
        setErrorMsg('Invalid JSON file format.');
        return;
      }
    } else {
      imported = rowsToMovies(parseDelimitedText(text));
    }
    if (imported.length === 0) {
      setErrorMsg('No movies found in uploaded file.');
      return;
    }
    onReplaceMovies(imported);
    onLogEvent?.('sheet', `Loaded ${imported.length} films from ${file.name}.`);
    setStatusMsg(`Loaded ${imported.length} movies from ${file.name}.`);
  };

  const handleDownloadCsv = () => {
    const csv = moviesToCsv(movies);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'shelfcut-movie-collection.csv';
    a.click();
    URL.revokeObjectURL(url);
    onLogEvent?.('export', `Exported ${movies.length} films to CSV backup.`);
  };

  const handleDownloadJsonForGithub = () => {
    const json = JSON.stringify(movies, null, 2);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'collection.json';
    a.click();
    URL.revokeObjectURL(url);
    onLogEvent?.(
      'export',
      `Exported ${movies.length} films to collection.json for GitHub Pages (public/collection.json).`
    );
    setStatusMsg(
      'Downloaded collection.json — replace public/collection.json in GitHub and push to bundle all films for Mobile & PC!'
    );
  };

  const handleCopyShareSheetUrl = async () => {
    const id = extractSpreadsheetId(sheetUrlInput) || sheetConnection?.spreadsheetId;
    if (!id) {
      setErrorMsg('Paste a public Google Sheet URL above first to build a ?sheet= bookmark link.');
      return;
    }
    const base = `${window.location.origin}${window.location.pathname}`;
    const link = `${base}?sheet=${encodeURIComponent(id)}`;
    await navigator.clipboard.writeText(link);
    setStatusMsg(`Copied mobile & PC bookmark link: ${link}`);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sheets-modal-title"
    >
      <div className="relative flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-[#302B27] bg-[#1A1816] text-[#F5F2EB]">
        <div className="flex items-center justify-between border-b border-[#302B27] px-6 py-4">
          <div className="flex items-center gap-2.5">
            <FileSpreadsheet className="h-5 w-5 text-[#E08E36]" aria-hidden="true" />
            <h2 id="sheets-modal-title" className="font-display text-xl font-semibold">
              Google Sheets Sync &amp; CSV Backup
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Google Sheets Sync dialog"
            className="rounded-lg p-1.5 text-[#A8A095] hover:bg-[#23201D] hover:text-[#F5F2EB]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="overflow-y-auto px-6 py-5 space-y-6">
          {/* Google Sign-In Section */}
          <section className="rounded-xl border border-[#302B27] bg-[#11100F] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-[#F5F2EB]">
                  Live Google Sheets Connection
                </h3>
                <p className="text-xs text-[#A8A095]">
                  Sign in with Google to load your private sheet and append new movies directly when added.
                </p>
              </div>

              {user && accessToken ? (
                <div className="flex items-center gap-3">
                  <span className="text-xs text-[#D6CFC5] truncate max-w-[180px]">
                    {user.email || user.displayName}
                  </span>
                  <button
                    type="button"
                    onClick={onSignOut}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#302B27] bg-[#1A1816] px-3 py-1.5 text-xs font-medium text-[#A8A095] hover:text-[#F5F2EB]"
                  >
                    <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                    Sign out
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={onSignIn}
                  disabled={isSigningIn}
                  className="gsi-material-button"
                >
                  <div className="gsi-material-button-content-wrapper">
                    <div className="gsi-material-button-icon">
                      <svg
                        version="1.1"
                        xmlns="http://www.w3.org/2000/svg"
                        viewBox="0 0 48 48"
                        style={{ display: 'block' }}
                      >
                        <path
                          fill="#EA4335"
                          d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                        />
                        <path
                          fill="#4285F4"
                          d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                        />
                        <path
                          fill="#FBBC05"
                          d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                        />
                        <path
                          fill="#34A853"
                          d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                        />
                      </svg>
                    </div>
                    <span className="gsi-material-button-contents">
                      {isSigningIn ? 'Signing in...' : 'Sign in with Google'}
                    </span>
                  </div>
                </button>
              )}
            </div>

            {authNotice && <p className="text-xs text-amber-300">{authNotice}</p>}

            {sheetConnection && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#302B27] pt-3 text-xs text-[#A8A095]">
                <span className="flex items-center gap-1.5 text-emerald-400">
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  Connected to {sheetConnection.spreadsheetTitle} ({sheetConnection.sheetName})
                </span>
                <span className="font-mono tabular-nums">{sheetConnection.rowCount} rows</span>
              </div>
            )}
          </section>

          {/* Existing Google Sheet URL / ID */}
          <section className="space-y-3">
            <label htmlFor="sheet-url-input" className="block text-xs font-medium text-[#A8A095]">
              Paste your Google Sheet URL or Spreadsheet ID
            </label>
            <div className="flex flex-wrap gap-2">
              <input
                id="sheet-url-input"
                type="text"
                value={sheetUrlInput}
                onChange={(e) => setSheetUrlInput(e.target.value)}
                placeholder="https://docs.google.com/spreadsheets/d/..."
                className="min-w-[220px] flex-1 rounded-lg border border-[#302B27] bg-[#11100F] px-3 py-2 text-sm text-[#F5F2EB] placeholder-[#6B645C] focus:border-[#E08E36] focus:outline-none"
              />
              {accessToken ? (
                <button
                  type="button"
                  onClick={handleInspectSheet}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#E08E36] px-4 py-2 text-sm font-semibold text-[#11100F] hover:bg-[#EA9E4A] whitespace-nowrap"
                >
                  <RefreshCw className="h-4 w-4" aria-hidden="true" />
                  Load Tabs
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handlePublicCsvImport}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#2A2622] px-4 py-2 text-sm font-medium text-[#F5F2EB] hover:bg-[#36302B] whitespace-nowrap"
                >
                  Import Public Sheet
                </button>
              )}
            </div>

            {accessToken && loadedMeta && availableTabs.length > 0 && (
              <div className="rounded-lg border border-[#302B27] bg-[#11100F] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold text-[#F5F2EB]">{loadedMeta.title}</div>
                    <div className="text-xs text-[#A8A095]">Select sheet tab to sync</div>
                  </div>
                  <select
                    aria-label="Select Google Sheet Tab"
                    value={selectedTab}
                    onChange={(e) => setSelectedTab(e.target.value)}
                    className="rounded-lg border border-[#302B27] bg-[#1A1816] px-3 py-1.5 text-sm text-[#F5F2EB]"
                  >
                    {availableTabs.map((tab) => (
                      <option key={tab} value={tab}>
                        {tab}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => handlePullFromSheet('replace')}
                    className="rounded-lg bg-[#E08E36] px-3.5 py-2 text-xs font-semibold text-[#11100F] hover:bg-[#EA9E4A] whitespace-nowrap"
                  >
                    Sync &amp; Replace Shelf
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePullFromSheet('merge')}
                    className="rounded-lg border border-[#302B27] bg-[#1A1816] px-3.5 py-2 text-xs font-medium text-[#F5F2EB] hover:bg-[#23201D] whitespace-nowrap"
                  >
                    Merge Into Current Shelf
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* Create Brand New Sheet (when signed in) */}
          {accessToken && (
            <section className="border-t border-[#302B27] pt-4 space-y-2">
              <label htmlFor="new-sheet-title" className="block text-xs font-medium text-[#A8A095]">
                Or create a brand-new formatted Google Sheet from your current collection
              </label>
              <div className="flex gap-2">
                <input
                  id="new-sheet-title"
                  type="text"
                  value={newSheetTitle}
                  onChange={(e) => setNewSheetTitle(e.target.value)}
                  className="flex-1 rounded-lg border border-[#302B27] bg-[#11100F] px-3 py-2 text-sm text-[#F5F2EB] focus:border-[#E08E36] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleCreateNewSheet}
                  className="rounded-lg border border-[#302B27] bg-[#23201D] px-4 py-2 text-sm font-medium text-[#F5F2EB] hover:bg-[#2E2A26] whitespace-nowrap"
                >
                  Create Sheet
                </button>
              </div>
            </section>
          )}

          {/* CSV / JSON File / GitHub Pages Bundle Export */}
          <section className="border-t border-[#302B27] pt-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#A8A095]">
                GitHub Pages Hosting &amp; Offline Backup
              </span>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleDownloadJsonForGithub}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#E08E36] px-3 py-1.5 text-xs font-semibold text-[#11100F] hover:bg-[#EA9E4A] whitespace-nowrap"
                >
                  <FileJson className="h-3.5 w-3.5" aria-hidden="true" />
                  Export collection.json
                </button>
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#302B27] bg-[#11100F] px-3 py-1.5 text-xs font-medium text-[#F5F2EB] hover:bg-[#23201D]">
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  Upload CSV / JSON
                  <input
                    type="file"
                    accept=".csv,.tsv,.txt,.json"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                </label>
                <button
                  type="button"
                  onClick={handleDownloadCsv}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#302B27] bg-[#11100F] px-3 py-1.5 text-xs font-medium text-[#F5F2EB] hover:bg-[#23201D] whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Download CSV
                </button>
                <button
                  type="button"
                  onClick={handleCopyShareSheetUrl}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#302B27] bg-[#11100F] px-3 py-1.5 text-xs font-medium text-[#F5F2EB] hover:bg-[#23201D] whitespace-nowrap"
                >
                  <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Copy ?sheet= Link
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onResetToStarter();
                    onLogEvent?.('shelf', 'Restored full bundled film collection.');
                    setStatusMsg('Restored full bundled film collection.');
                  }}
                  className="rounded-lg border border-[#302B27] bg-[#11100F] px-3 py-1.5 text-xs font-medium text-[#A8A095] hover:text-[#F5F2EB] whitespace-nowrap"
                >
                  Restore Bundled Collection
                </button>
              </div>
            </div>
            <p className="text-[11px] text-[#A8A095] leading-relaxed">
              For free GitHub Pages hosting on both PC &amp; mobile: click{' '}
              <span className="text-[#F5F2EB]">Export collection.json</span> and save it into{' '}
              <span className="font-mono text-[#E08E36]">public/collection.json</span> before pushing to GitHub, or bookmark a{' '}
              <span className="font-mono text-[#E08E36]">?sheet=ID</span> URL for a public Google Sheet.
            </p>

            <div className="space-y-2">
              <textarea
                rows={3}
                value={pasteCsv}
                onChange={(e) => setPasteCsv(e.target.value)}
                placeholder="Paste rows directly from Google Sheets or CSV (with Title, Year, Director, Genres, Vibes columns)..."
                className="w-full rounded-lg border border-[#302B27] bg-[#11100F] px-3 py-2 text-xs font-mono text-[#F5F2EB] placeholder-[#6B645C] focus:border-[#E08E36] focus:outline-none"
              />
              {pasteCsv.trim() && (
                <button
                  type="button"
                  onClick={handlePasteImport}
                  className="rounded-lg bg-[#2A2622] px-3 py-1.5 text-xs font-medium text-[#F5F2EB] hover:bg-[#36302B]"
                >
                  Merge Pasted Rows
                </button>
              )}
            </div>
          </section>

          {busyMessage && <p className="text-xs text-[#E08E36]">{busyMessage}</p>}
          {statusMsg && <p className="text-xs text-emerald-400">{statusMsg}</p>}
          {errorMsg && (
            <p className="rounded-lg border border-red-900/60 bg-red-950/40 px-3 py-2 text-xs text-red-200">
              {errorMsg}
            </p>
          )}
        </div>

        {/* Confirmation Sub-Dialog for Mutating / Replacing Sheet Operations */}
        {pendingAction && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/80 p-6">
            <div className="w-full max-w-md rounded-xl border border-[#302B27] bg-[#1A1816] p-6 space-y-4">
              <h3 className="font-display text-lg font-semibold text-[#F5F2EB]">
                {pendingAction.title}
              </h3>
              <p className="text-sm text-[#A8A095] leading-relaxed">
                {pendingAction.description}
              </p>
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setPendingAction(null)}
                  className="rounded-lg border border-[#302B27] bg-[#11100F] px-4 py-2 text-xs font-medium text-[#A8A095] hover:text-[#F5F2EB]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const action = pendingAction;
                    setPendingAction(null);
                    setErrorMsg(null);
                    try {
                      await action.run();
                    } catch (err) {
                      setErrorMsg(err instanceof Error ? err.message : 'Action failed.');
                    } finally {
                      setBusyMessage(null);
                    }
                  }}
                  className="rounded-lg bg-[#E08E36] px-4 py-2 text-xs font-semibold text-[#11100F] hover:bg-[#EA9E4A]"
                >
                  {pendingAction.confirmLabel}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
