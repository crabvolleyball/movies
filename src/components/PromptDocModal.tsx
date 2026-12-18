import { useMemo, useState } from 'react';
import { Check, Copy, Download, FileText, History, X } from 'lucide-react';
import type { ActivityLogEntry } from '../lib/activityLog';
import { buildCompletePlansAndLogDocument } from '../lib/promptDocument';

interface PromptDocModalProps {
  isOpen: boolean;
  onClose: () => void;
  logEntries: ActivityLogEntry[];
  movieCount: number;
  connectedSheetLabel?: string;
}

export function PromptDocModal({
  isOpen,
  onClose,
  logEntries,
  movieCount,
  connectedSheetLabel,
}: PromptDocModalProps) {
  const [copied, setCopied] = useState(false);
  const [activeTab, setActiveTab] = useState<'plans' | 'log'>('plans');

  const fullDocument = useMemo(
    () => buildCompletePlansAndLogDocument(logEntries, movieCount, connectedSheetLabel),
    [logEntries, movieCount, connectedSheetLabel]
  );

  if (!isOpen) return null;

  const handleCopy = async () => {
    await navigator.clipboard.writeText(fullDocument);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleDownload = () => {
    const blob = new Blob([fullDocument], {
      type: 'text/plain;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'ShelfCut-Future-Plans-and-Log.txt';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="prompt-doc-title"
    >
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-[#302B27] bg-[#1A1816] text-[#F5F2EB]">
        <div className="flex items-center justify-between gap-3 border-b border-[#302B27] px-4 sm:px-6 py-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <FileText className="h-5 w-5 shrink-0 text-[#E08E36]" aria-hidden="true" />
            <h2 id="prompt-doc-title" className="font-display text-lg sm:text-xl font-semibold truncate">
              Future Plans &amp; Session Log
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Saved Prompt Document"
            className="rounded-lg p-1.5 text-[#A8A095] hover:bg-[#23201D] hover:text-[#F5F2EB] shrink-0"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Section Tabs */}
        <div className="flex items-center gap-2 border-b border-[#302B27] bg-[#141210] px-4 sm:px-6 py-2.5">
          <button
            type="button"
            onClick={() => setActiveTab('plans')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              activeTab === 'plans'
                ? 'bg-[#E08E36] text-[#11100F]'
                : 'text-[#A8A095] hover:text-[#F5F2EB]'
            }`}
          >
            <FileText className="h-3.5 w-3.5" aria-hidden="true" />
            Future Plans &amp; Prompts
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('log')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              activeTab === 'log'
                ? 'bg-[#E08E36] text-[#11100F]'
                : 'text-[#A8A095] hover:text-[#F5F2EB]'
            }`}
          >
            <History className="h-3.5 w-3.5" aria-hidden="true" />
            Session Log ({logEntries.length})
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          {activeTab === 'plans' ? (
            <pre className="overflow-x-auto whitespace-pre-wrap break-words rounded-lg border border-[#302B27] bg-[#11100F] p-3 sm:p-4 font-mono text-[11px] sm:text-xs leading-relaxed text-[#D6CFC5]">
              {fullDocument}
            </pre>
          ) : (
            <div className="space-y-2.5">
              {logEntries.map((entry) => (
                <div
                  key={entry.id}
                  className="rounded-lg border border-[#302B27] bg-[#11100F] px-3.5 py-2.5 space-y-1"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
                    <span className="uppercase text-[#E08E36] font-semibold">
                      {entry.category}
                    </span>
                    <span className="text-[#A8A095] tabular-nums">
                      {new Date(entry.timestamp).toLocaleString()}
                    </span>
                  </div>
                  <p className="text-xs text-[#F5F2EB] leading-relaxed">{entry.summary}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#302B27] px-4 sm:px-6 py-4">
          <span className="text-xs text-[#A8A095]">
            Repo files: PROMPT_AND_SPECS.txt &amp; public/FUTURE_PLANS_AND_LOG.txt
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#302B27] bg-[#11100F] px-3.5 py-2 text-xs font-medium text-[#F5F2EB] hover:bg-[#23201D] whitespace-nowrap"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {copied ? 'Copied' : 'Copy All'}
            </button>
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#E08E36] px-4 py-2 text-xs font-semibold text-[#11100F] hover:bg-[#EA9E4A] whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Download .txt
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
