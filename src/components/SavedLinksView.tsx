import { useState } from 'react';
import { ArrowUpRight, Check, Copy, Search, Trash2 } from 'lucide-react';
import type { SavedLinkEntry } from '../shared/smartPack';

interface SavedLinksViewProps {
  entries: SavedLinkEntry[];
  onLoadEntry: (entry: SavedLinkEntry) => void;
  onDeleteEntry: (id: string) => void;
  onClearAll: () => void;
  onGoToGenerator: () => void;
}

export function SavedLinksView({
  entries,
  onLoadEntry,
  onDeleteEntry,
  onClearAll,
  onGoToGenerator,
}: SavedLinksViewProps) {
  const [search, setSearch] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const normalizedSearch = search.trim().toLowerCase();
  const filtered = entries.filter((entry) => {
    if (!normalizedSearch) return true;
    return (
      entry.projectTitle.toLowerCase().includes(normalizedSearch) ||
      entry.projectId.includes(normalizedSearch) ||
      entry.apiUrl.toLowerCase().includes(normalizedSearch) ||
      entry.author.toLowerCase().includes(normalizedSearch)
    );
  });

  const handleCopy = async (entry: SavedLinkEntry) => {
    try {
      await navigator.clipboard.writeText(entry.apiUrl);
      setCopiedId(entry.id);
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0F172A]">
            Saved API Links
          </h1>
          <p className="mt-1 text-sm text-[#525B6B]">
            Stored locally in your browser so you can reopen, copy, or update project packaging URLs anytime.
          </p>
        </div>
        {entries.length > 0 && (
          <button
            type="button"
            onClick={onClearAll}
            className="text-xs font-medium text-[#B91C1C] hover:text-[#7F1D1D] self-start sm:self-auto whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            Clear all saved links
          </button>
        )}
      </div>

      {entries.length === 0 ? (
        <div className="rounded-lg border border-[#E2E6ED] bg-[#FFFFFF] px-6 py-14 text-center">
          <h2 className="font-display text-lg font-semibold text-[#0F172A]">
            No saved API links yet
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-[#525B6B]">
            Generate a REST API URL for any Scratch project and click Save Link to keep it ready here.
          </p>
          <button
            type="button"
            onClick={onGoToGenerator}
            className="mt-5 inline-flex items-center rounded-md bg-[#C23822] px-4 py-2 text-sm font-semibold text-white hover:bg-[#A62C19] transition-colors cursor-pointer"
          >
            Open URL Generator
          </button>
        </div>
      ) : (
        <div className="rounded-lg border border-[#E2E6ED] bg-[#FFFFFF] overflow-hidden">
          <div className="flex items-center justify-between gap-4 border-b border-[#E2E6ED] px-5 py-3 bg-[#FAFBFD]">
            <div className="relative flex-1 max-w-sm">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]"
                aria-hidden="true"
              />
              <label htmlFor="saved-search" className="sr-only">
                Search saved API links
              </label>
              <input
                id="saved-search"
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter by title, author, or project ID"
                className="w-full rounded-md border border-[#CBD5E1] bg-white pl-9 pr-3 py-1.5 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#C23822] focus:outline-none focus:ring-2 focus:ring-[#C23822]/20"
              />
            </div>
            <span className="text-xs text-[#525B6B] tabular-nums whitespace-nowrap shrink-0">
              {filtered.length} of {entries.length}
            </span>
          </div>

          {filtered.length === 0 ? (
            <div className="px-5 py-10 text-center text-sm text-[#525B6B]">
              No saved links match "{search}".
            </div>
          ) : (
            <div className="divide-y divide-[#EEF0F4]">
              {filtered.map((entry) => (
                <div
                  key={entry.id}
                  className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 px-5 py-4 hover:bg-[#FAFBFD] transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <h3 className="font-display text-sm font-semibold text-[#0F172A]">
                        {entry.projectTitle}
                      </h3>
                      <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
                      <span className="text-xs text-[#525B6B]">by {entry.author}</span>
                      <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
                      <span className="text-xs font-mono text-[#525B6B] tabular-nums">
                        ID {entry.projectId}
                      </span>
                      <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
                      <span className="text-xs text-[#525B6B] tabular-nums">
                        {new Date(entry.savedAt).toLocaleDateString()}
                      </span>
                    </div>
                    <p className="mt-1 truncate font-mono text-xs text-[#525B6B]">
                      {entry.apiUrl}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onLoadEntry(entry)}
                      className="rounded-md border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A] hover:bg-[#F1F3F6] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Edit in Generator
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopy(entry)}
                      aria-label={`Copy URL for ${entry.projectTitle}`}
                      className="inline-flex items-center gap-1 rounded-md border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A] hover:bg-[#F1F3F6] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {copiedId === entry.id ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          Copy
                        </>
                      )}
                    </button>
                    <a
                      href={entry.apiUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Open API URL for ${entry.projectTitle}`}
                      className="inline-flex items-center justify-center rounded-md border border-[#CBD5E1] bg-white p-1.5 text-[#525B6B] hover:text-[#0F172A] hover:bg-[#F1F3F6] transition-colors"
                    >
                      <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                    </a>
                    <button
                      type="button"
                      onClick={() => onDeleteEntry(entry.id)}
                      aria-label={`Delete saved link for ${entry.projectTitle}`}
                      className="inline-flex items-center justify-center rounded-md border border-transparent p-1.5 text-[#525B6B] hover:text-[#B91C1C] hover:bg-[#FEF2F2] transition-colors cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
