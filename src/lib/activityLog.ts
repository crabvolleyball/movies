export type ActivityCategory =
  | 'build'
  | 'shelf'
  | 'sheet'
  | 'roulette'
  | 'bracket'
  | 'export';

export interface ActivityLogEntry {
  id: string;
  timestamp: string;
  category: ActivityCategory;
  summary: string;
}

export const INITIAL_SESSION_LOG: ActivityLogEntry[] = [
  {
    id: 'log-init-1',
    timestamp: '2026-12-17T14:30:00Z',
    category: 'build',
    summary:
      'Built ShelfCut 3D WebGL DVD Library (Three.js walnut bookcase, hover grab-off-shelf inspection, multi-facet filters).',
  },
  {
    id: 'log-init-2',
    timestamp: '2026-12-17T14:40:00Z',
    category: 'build',
    summary:
      'Implemented Two-Player Movie Roulette (3 picks each -> eliminate 1 -> showdown), 16/32 Tournament Bracket, and Google Sheets OAuth integration.',
  },
  {
    id: 'log-init-3',
    timestamp: '2026-12-17T14:55:00Z',
    category: 'build',
    summary:
      'Calibrated 3D shelf camera framing above dock, fixed spine raycasting, improved cover enrichment, and verified desktop & mobile views.',
  },
  {
    id: 'log-init-4',
    timestamp: '2026-12-17T15:12:00Z',
    category: 'export',
    summary:
      'Added GitHub Pages free hosting workflow (.github/workflows/deploy.yml), static API fallbacks, collection.json export, mobile touch controls, and persistent Activity Log.',
  },
  {
    id: 'log-init-5',
    timestamp: '2026-12-17T15:25:00Z',
    category: 'shelf',
    summary:
      'Imported all 670 personal films & TV seasons from spreadsheet, enriched 100% with real IMDb/TVMaze/Wikipedia cover art & metadata, added lazy GPU cover loading, and added 14-bay 3D shelf pagination for Mobile & PC.',
  },
];

export function appendLogEntry(
  entries: ActivityLogEntry[],
  category: ActivityCategory,
  summary: string,
  timestamp = new Date().toISOString()
): ActivityLogEntry[] {
  const next: ActivityLogEntry = {
    id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp,
    category,
    summary: summary.trim(),
  };
  return [next, ...entries].slice(0, 200);
}

export function formatActivityLogText(entries: ActivityLogEntry[]): string {
  if (entries.length === 0) {
    return 'No session events recorded yet.';
  }
  return entries
    .map((entry) => `[${entry.timestamp}] [${entry.category.toUpperCase()}] ${entry.summary}`)
    .join('\n');
}
