import { useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_PACK_OPTIONS,
  SAMPLE_PROJECTS,
  buildApiUrl,
  parseProjectInput,
  type PackOptions,
  type ProjectMeta,
  type SavedLinkEntry,
  type UrlStyle,
} from './shared/smartPack';
import { Header, type AppView } from './components/Header';
import { ProjectMetaPreview } from './components/ProjectMetaPreview';
import { OptionsPanel } from './components/OptionsPanel';
import { ApiUrlOutput, type RunResult } from './components/ApiUrlOutput';
import { GitHubReleaseCard } from './components/GitHubReleaseCard';
import { SavedLinksView } from './components/SavedLinksView';
import { ApiDocsView } from './components/ApiDocsView';
import { loadSavedLinks, saveLinksToStorage } from './utils/storage';

export default function App() {
  const baseUrl = useMemo(() => {
    if (typeof window !== 'undefined' && window.location?.origin) {
      return window.location.origin;
    }
    return '';
  }, []);

  const [activeView, setActiveView] = useState<AppView>('generator');
  const [projectInput, setProjectInput] = useState('1374399929');
  const [options, setOptions] = useState<PackOptions>(DEFAULT_PACK_OPTIONS);
  const [urlStyle, setUrlStyle] = useState<UrlStyle>('path');

  const [meta, setMeta] = useState<ProjectMeta | null>(null);
  const [metaLoading, setMetaLoading] = useState(false);
  const [metaError, setMetaError] = useState<string | null>(null);

  const [savedLinks, setSavedLinks] = useState<SavedLinkEntry[]>(() => loadSavedLinks());

  const [running, setRunning] = useState(false);
  const [runResult, setRunResult] = useState<RunResult | null>(null);
  const blobUrlRef = useRef<string | null>(null);

  const parsedInput = useMemo(() => parseProjectInput(projectInput), [projectInput]);
  const validProjectId = parsedInput.ok ? parsedInput.projectId : null;
  const inputError = projectInput.trim() && !parsedInput.ok ? parsedInput.error : null;

  const apiUrl = useMemo(() => {
    if (!validProjectId) return '';
    return buildApiUrl(baseUrl, validProjectId, options, urlStyle);
  }, [baseUrl, validProjectId, options, urlStyle]);

  const downloadUrl = useMemo(() => {
    if (!validProjectId) return '';
    return buildApiUrl(baseUrl, validProjectId, { ...options, download: true }, urlStyle);
  }, [baseUrl, validProjectId, options, urlStyle]);

  const isSaved = useMemo(
    () => Boolean(apiUrl && savedLinks.some((entry) => entry.apiUrl === apiUrl)),
    [apiUrl, savedLinks]
  );

  // Clean up object URL on unmount
  useEffect(() => {
    return () => {
      if (blobUrlRef.current) {
        URL.revokeObjectURL(blobUrlRef.current);
      }
    };
  }, []);

  // Fetch project metadata when project ID changes
  useEffect(() => {
    if (!validProjectId) {
      setMeta(null);
      setMetaError(null);
      setMetaLoading(false);
      return;
    }

    let cancelled = false;
    setMetaLoading(true);
    setMetaError(null);

    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(`/api/project-meta/${encodeURIComponent(validProjectId)}`);
        if (!res.ok) {
          const payload = await res.json().catch(() => ({}));
          throw new Error(payload.error || `Could not load metadata (HTTP ${res.status}).`);
        }
        const data = (await res.json()) as ProjectMeta;
        if (!cancelled) {
          setMeta(data);
          setMetaError(null);
        }
      } catch (err: any) {
        if (!cancelled) {
          setMeta(null);
          setMetaError(err?.message || 'Metadata lookup failed.');
        }
      } finally {
        if (!cancelled) {
          setMetaLoading(false);
        }
      }
    }, 280);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [validProjectId]);

  const updateSavedLinks = (next: SavedLinkEntry[]) => {
    setSavedLinks(next);
    saveLinksToStorage(next);
  };

  const handleSaveLink = () => {
    if (!validProjectId || !apiUrl) return;
    if (savedLinks.some((entry) => entry.apiUrl === apiUrl)) {
      return;
    }
    const newEntry: SavedLinkEntry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      projectId: validProjectId,
      projectTitle: meta?.title || options.title.trim() || `Project ${validProjectId}`,
      author: meta?.author || 'Unknown',
      apiUrl,
      urlStyle,
      options: { ...options },
      savedAt: new Date().toISOString(),
    };
    updateSavedLinks([newEntry, ...savedLinks]);
  };

  const handleDeleteSavedLink = (id: string) => {
    updateSavedLinks(savedLinks.filter((entry) => entry.id !== id));
  };

  const handleLoadSavedEntry = (entry: SavedLinkEntry) => {
    setProjectInput(entry.projectId);
    setOptions({ ...DEFAULT_PACK_OPTIONS, ...entry.options });
    setUrlStyle(entry.urlStyle);
    setActiveView('generator');
  };

  const handleRunEndpoint = async () => {
    if (!validProjectId || !apiUrl) return;

    if (blobUrlRef.current) {
      URL.revokeObjectURL(blobUrlRef.current);
      blobUrlRef.current = null;
    }

    setRunning(true);
    setRunResult(null);

    const requestUrl = buildApiUrl(baseUrl, validProjectId, { ...options, download: false }, urlStyle);
    const started = performance.now();

    try {
      const res = await fetch(requestUrl);
      const elapsed = Math.round(performance.now() - started);

      if (!res.ok) {
        const errPayload = await res.json().catch(() => ({ error: `Request failed with HTTP ${res.status}.` }));
        setRunResult({
          status: res.status,
          ok: false,
          bytes: 0,
          durationMs: elapsed,
          cache: 'NONE',
          filename: '',
          title: '',
          contentType: res.headers.get('content-type') || 'application/json',
          blobUrl: null,
          error: errPayload.error || `HTTP ${res.status}`,
        });
        return;
      }

      const blob = await res.blob();
      const objectUrl = URL.createObjectURL(blob);
      blobUrlRef.current = objectUrl;

      const disposition = res.headers.get('content-disposition') || '';
      const filenameMatch = disposition.match(/filename="([^"]+)"/i);
      const filename = filenameMatch?.[1] || `project-${validProjectId}.html`;
      const rawTitleHeader = res.headers.get('x-smart-pack-title');
      const title = rawTitleHeader ? decodeURIComponent(rawTitleHeader) : meta?.title || `Project ${validProjectId}`;
      const serverDuration = Number(res.headers.get('x-smart-pack-duration-ms'));
      const cache = res.headers.get('x-smart-pack-cache') || 'MISS';

      setRunResult({
        status: res.status,
        ok: true,
        bytes: blob.size,
        durationMs: Number.isFinite(serverDuration) && serverDuration > 0 ? serverDuration : elapsed,
        cache,
        filename,
        title,
        contentType: res.headers.get('content-type') || 'text/html',
        blobUrl: objectUrl,
        error: null,
      });
    } catch (err: any) {
      setRunResult({
        status: 0,
        ok: false,
        bytes: 0,
        durationMs: Math.round(performance.now() - started),
        cache: 'NONE',
        filename: '',
        title: '',
        contentType: '',
        blobUrl: null,
        error: err?.message || 'Network error while reaching the packager API.',
      });
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F8FA] text-[#0F172A]">
      <Header
        activeView={activeView}
        savedCount={savedLinks.length}
        onNavigate={setActiveView}
        onRunActiveUrl={handleRunEndpoint}
        canRun={Boolean(validProjectId) && !running}
      />

      <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-8 sm:px-6 sm:py-10">
        {activeView === 'generator' && (
          <div className="space-y-8">
            {/* Concise editorial intro */}
            <div className="max-w-2xl">
              <h1
                className="font-display text-3xl sm:text-[2.5rem] font-bold tracking-tight leading-[1.12] text-[#0F172A]"
                style={{ textWrap: 'balance' }}
              >
                Generate an HTML packaging API link for any Scratch project
              </h1>
              <p className="mt-2.5 text-sm sm:text-[15px] leading-relaxed text-[#525B6B]">
                Powered by TurboWarp Packager. Publish large 29 MB+ Scratch projects to a permanent GitHub Release URL via GitHub Actions, or generate a direct REST API link for smaller projects.
              </p>
            </div>

            {/* Primary 2-column workspace */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left Column: Project Source & Options */}
              <div className="lg:col-span-6 space-y-5">
                <section
                  aria-label="Project source"
                  className="rounded-lg border border-[#E2E6ED] bg-[#FFFFFF] p-5 space-y-4"
                >
                  <div>
                    <label
                      htmlFor="project-input"
                      className="block font-display text-base font-semibold text-[#0F172A]"
                    >
                      Scratch Project ID or URL
                    </label>
                    <p className="mt-0.5 text-xs text-[#525B6B]">
                      Accepts numeric IDs, <code className="font-mono">scratch.mit.edu/projects/...</code>, or <code className="font-mono">turbowarp.org/...</code> links.
                    </p>

                    <div className="mt-3 flex gap-2">
                      <input
                        id="project-input"
                        type="text"
                        value={projectInput}
                        onChange={(e) => setProjectInput(e.target.value)}
                        placeholder="e.g. 1374399929 or https://scratch.mit.edu/projects/60917032"
                        aria-invalid={Boolean(inputError)}
                        aria-describedby={inputError ? 'project-input-error' : undefined}
                        className={`min-w-0 flex-1 rounded-md border bg-white px-3.5 py-2.5 text-sm font-mono text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 ${
                          inputError
                            ? 'border-[#DC2626] focus:border-[#DC2626] focus:ring-[#DC2626]/20'
                            : 'border-[#CBD5E1] focus:border-[#C23822] focus:ring-[#C23822]/20'
                        }`}
                      />
                      {projectInput && (
                        <button
                          type="button"
                          onClick={() => setProjectInput('')}
                          className="rounded-md border border-[#E2E6ED] bg-[#F7F8FA] px-3 py-2 text-xs font-medium text-[#525B6B] hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          Clear
                        </button>
                      )}
                    </div>

                    {inputError && (
                      <p
                        id="project-input-error"
                        role="alert"
                        className="mt-2 text-xs font-medium text-[#B91C1C]"
                      >
                        {inputError}
                      </p>
                    )}

                    {/* Quick sample selectors */}
                    <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-xs">
                      <span className="text-[#525B6B]">Examples:</span>
                      {SAMPLE_PROJECTS.map((sample, idx) => (
                        <span key={sample.id} className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setProjectInput(sample.id)}
                            className={`font-medium transition-colors cursor-pointer underline-offset-4 hover:underline ${
                              validProjectId === sample.id
                                ? 'text-[#C23822] underline'
                                : 'text-[#0F172A] hover:text-[#C23822]'
                            }`}
                          >
                            {sample.label}
                          </button>
                          {idx < SAMPLE_PROJECTS.length - 1 && (
                            <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
                          )}
                        </span>
                      ))}
                    </div>
                  </div>

                  <ProjectMetaPreview
                    projectId={validProjectId}
                    meta={meta}
                    loading={metaLoading}
                    error={metaError}
                  />
                </section>

                <OptionsPanel
                  options={options}
                  onChange={setOptions}
                  onReset={() => setOptions(DEFAULT_PACK_OPTIONS)}
                />
              </div>

              {/* Right Column: GitHub Release Output, Live API Link & Code Snippets */}
              <div className="lg:col-span-6 space-y-5">
                <GitHubReleaseCard projectId={validProjectId} />
                <ApiUrlOutput
                  projectId={validProjectId}
                  apiUrl={apiUrl}
                  downloadUrl={downloadUrl}
                  urlStyle={urlStyle}
                  options={options}
                  isSaved={isSaved}
                  running={running}
                  runResult={runResult}
                  onUrlStyleChange={setUrlStyle}
                  onSaveLink={handleSaveLink}
                  onRunEndpoint={handleRunEndpoint}
                  onClosePreview={() => setRunResult(null)}
                />
              </div>
            </div>
          </div>
        )}

        {activeView === 'saved' && (
          <SavedLinksView
            entries={savedLinks}
            onLoadEntry={handleLoadSavedEntry}
            onDeleteEntry={handleDeleteSavedLink}
            onClearAll={() => updateSavedLinks([])}
            onGoToGenerator={() => setActiveView('generator')}
          />
        )}

        {activeView === 'docs' && <ApiDocsView baseUrl={baseUrl} />}
      </main>

      <footer className="border-t border-[#E2E6ED] bg-[#FFFFFF]">
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-3 px-4 py-5 text-xs text-[#525B6B] sm:px-6">
          <span>Smart Pack · Standalone HTML packaging powered by TurboWarp Packager</span>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setActiveView('docs')}
              className="hover:text-[#0F172A] transition-colors cursor-pointer"
            >
              API Reference
            </button>
            <a
              href="/api/health"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[#0F172A] transition-colors font-mono"
            >
              /api/health
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
