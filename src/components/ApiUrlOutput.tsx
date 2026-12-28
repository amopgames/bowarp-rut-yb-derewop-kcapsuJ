import { useState } from 'react';
import {
  Bookmark,
  Check,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  Play,
  X,
} from 'lucide-react';
import {
  buildCodeSnippets,
  formatBytes,
  type PackOptions,
  type UrlStyle,
} from '../shared/smartPack';

export interface RunResult {
  status: number;
  ok: boolean;
  bytes: number;
  durationMs: number;
  cache: string;
  filename: string;
  title: string;
  contentType: string;
  blobUrl: string | null;
  error: string | null;
}

interface ApiUrlOutputProps {
  projectId: string | null;
  apiUrl: string;
  downloadUrl: string;
  urlStyle: UrlStyle;
  options: PackOptions;
  isSaved: boolean;
  running: boolean;
  runResult: RunResult | null;
  onUrlStyleChange: (style: UrlStyle) => void;
  onSaveLink: () => void;
  onRunEndpoint: () => void;
  onClosePreview: () => void;
}

type SnippetTab = 'curl' | 'javascript' | 'python' | 'iframe';

export function ApiUrlOutput({
  projectId,
  apiUrl,
  downloadUrl,
  urlStyle,
  options,
  isSaved,
  running,
  runResult,
  onUrlStyleChange,
  onSaveLink,
  onRunEndpoint,
  onClosePreview,
}: ApiUrlOutputProps) {
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [snippetTab, setSnippetTab] = useState<SnippetTab>('curl');
  const [copiedSnippet, setCopiedSnippet] = useState(false);
  const [showPreview, setShowPreview] = useState(true);

  const snippets = buildCodeSnippets(
    apiUrl || `${window.location.origin}/api/pack/104.html`,
    projectId || '104',
    options
  );

  const copyText = async (value: string, target: 'url' | 'snippet') => {
    try {
      await navigator.clipboard.writeText(value);
      if (target === 'url') {
        setCopiedUrl(true);
        setTimeout(() => setCopiedUrl(false), 1800);
      } else {
        setCopiedSnippet(true);
        setTimeout(() => setCopiedSnippet(false), 1800);
      }
    } catch {
      // Clipboard API may be blocked in some contexts
    }
  };

  return (
    <div className="space-y-5">
      {/* Primary API URL Generator Output */}
      <section
        aria-label="Generated REST API URL"
        className="rounded-lg border border-[#E2E6ED] bg-[#FFFFFF]"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E6ED] px-5 py-3.5">
          <div>
            <h2 className="font-display text-base font-semibold text-[#0F172A]">
              Generated API URL
            </h2>
            <p className="mt-0.5 text-xs text-[#525B6B]">
              Returns a self-contained TurboWarp HTML file via GET.
            </p>
          </div>
          <div
            role="group"
            aria-label="URL format"
            className="inline-flex items-center gap-1 rounded-md bg-[#EEF0F4] p-1"
          >
            <button
              type="button"
              onClick={() => onUrlStyleChange('path')}
              aria-pressed={urlStyle === 'path'}
              className={`px-2.5 py-1 text-xs font-medium rounded-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                urlStyle === 'path'
                  ? 'bg-white text-[#0F172A] shadow-xs'
                  : 'text-[#525B6B] hover:text-[#0F172A]'
              }`}
            >
              Path URL
            </button>
            <button
              type="button"
              onClick={() => onUrlStyleChange('query')}
              aria-pressed={urlStyle === 'query'}
              className={`px-2.5 py-1 text-xs font-medium rounded-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                urlStyle === 'query'
                  ? 'bg-white text-[#0F172A] shadow-xs'
                  : 'text-[#525B6B] hover:text-[#0F172A]'
              }`}
            >
              Query URL
            </button>
          </div>
        </div>

        <div className="p-5 space-y-4">
          {/* URL Display Box */}
          <div className="rounded-md border border-[#E2E6ED] bg-[#F1F3F6] px-3.5 py-3">
            <div className="flex items-start gap-2.5">
              <span className="mt-0.5 font-mono text-[11px] font-semibold text-[#15803D] shrink-0">
                GET
              </span>
              <code
                data-testid="generated-api-url"
                className="min-w-0 flex-1 break-all font-mono text-[13px] leading-relaxed text-[#0F172A] select-all"
              >
                {projectId ? apiUrl : 'Enter a valid Scratch project ID or URL to generate its endpoint.'}
              </code>
            </div>
          </div>

          {/* Primary Action Row */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => copyText(apiUrl, 'url')}
              disabled={!projectId}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#C23822] px-3.5 py-2 text-xs sm:text-[13px] font-semibold text-white hover:bg-[#A62C19] disabled:bg-[#CBD5E1] disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C23822] focus-visible:ring-offset-2"
            >
              {copiedUrl ? (
                <>
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  Copied URL
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  Copy URL
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setShowPreview(true);
                onRunEndpoint();
              }}
              disabled={!projectId || running}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-xs sm:text-[13px] font-medium text-[#0F172A] hover:bg-[#F7F8FA] disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C23822]"
            >
              {running ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  Packaging...
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  Run & Preview
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onSaveLink}
              disabled={!projectId}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-xs sm:text-[13px] font-medium text-[#0F172A] hover:bg-[#F7F8FA] disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C23822]"
            >
              <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
              {isSaved ? 'Saved' : 'Save Link'}
            </button>

            {projectId && (
              <a
                href={downloadUrl}
                download
                className="inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-xs sm:text-[13px] font-medium text-[#0F172A] hover:bg-[#F7F8FA] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C23822]"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Download
              </a>
            )}
          </div>

          {/* Live Response & Preview */}
          {(running || runResult) && (
            <div className="border-t border-[#E2E6ED] pt-4 space-y-3">
              {running && (
                <div className="flex items-center gap-2.5 text-sm text-[#525B6B]" role="status">
                  <Loader2 className="h-4 w-4 animate-spin text-[#C23822]" aria-hidden="true" />
                  Fetching project and compiling standalone HTML via TurboWarp Packager...
                </div>
              )}

              {!running && runResult && (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono tabular-nums">
                      <span
                        className={`font-semibold ${
                          runResult.ok ? 'text-[#15803D]' : 'text-[#B91C1C]'
                        }`}
                      >
                        HTTP {runResult.status} {runResult.ok ? 'OK' : 'Error'}
                      </span>
                      {runResult.ok && (
                        <>
                          <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
                          <span className="text-[#0F172A]">{formatBytes(runResult.bytes)}</span>
                          <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
                          <span className="text-[#525B6B]">{runResult.durationMs} ms</span>
                          <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
                          <span className="text-[#525B6B]">{runResult.cache}</span>
                        </>
                      )}
                    </div>

                    <div className="flex items-center gap-3">
                      {runResult.ok && (
                        <a
                          href={apiUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-medium text-[#525B6B] hover:text-[#0F172A] whitespace-nowrap shrink-0"
                        >
                          Open raw HTML
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setShowPreview(false);
                          onClosePreview();
                        }}
                        aria-label="Close API response preview"
                        className="inline-flex items-center gap-1 text-[#525B6B] hover:text-[#0F172A] cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                        Dismiss
                      </button>
                    </div>
                  </div>

                  {runResult.error && (
                    <div className="rounded-md border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-sm text-[#991B1B]">
                      {runResult.error}
                    </div>
                  )}

                  {runResult.ok && runResult.blobUrl && showPreview && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs text-[#525B6B]">
                        <span>
                          Live preview of <span className="font-mono text-[#0F172A]">{runResult.filename}</span>
                        </span>
                        <a
                          href={runResult.blobUrl}
                          download={runResult.filename}
                          className="font-medium text-[#C23822] hover:text-[#A62C19]"
                        >
                          Save compiled file
                        </a>
                      </div>
                      <div className="overflow-hidden rounded-md border border-[#E2E6ED] bg-[#000000] aspect-[4/3] max-h-[420px] w-full">
                        <iframe
                          title={`Packaged HTML preview for ${runResult.title}`}
                          src={runResult.blobUrl}
                          sandbox="allow-scripts allow-pointer-lock allow-downloads"
                          allow="autoplay; fullscreen; gamepad"
                          className="h-full w-full border-0"
                        />
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Integration Snippets */}
      <section
        aria-label="Code snippets"
        className="rounded-lg border border-[#E2E6ED] bg-[#FFFFFF]"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E6ED] px-5 py-3">
          <div role="tablist" aria-label="Snippet language" className="flex items-center gap-1">
            {(
              [
                { id: 'curl', label: 'cURL' },
                { id: 'javascript', label: 'JavaScript' },
                { id: 'python', label: 'Python' },
                { id: 'iframe', label: 'HTML Embed' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={snippetTab === tab.id}
                onClick={() => setSnippetTab(tab.id)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  snippetTab === tab.id
                    ? 'bg-[#F1F3F6] text-[#0F172A]'
                    : 'text-[#525B6B] hover:text-[#0F172A]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => copyText(snippets[snippetTab], 'snippet')}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#525B6B] hover:text-[#0F172A] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            {copiedSnippet ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
                Copied
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                Copy snippet
              </>
            )}
          </button>
        </div>

        <pre className="overflow-x-auto bg-[#0F172A] px-5 py-4 text-[12.5px] leading-relaxed font-mono text-[#E2E8F0] rounded-b-lg">
          <code>{snippets[snippetTab]}</code>
        </pre>
      </section>
    </div>
  );
}
