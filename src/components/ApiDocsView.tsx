import { useState, useRef } from 'react';
import { Download, Loader2, Upload } from 'lucide-react';
import { formatBytes } from '../shared/smartPack';

interface ApiDocsViewProps {
  baseUrl: string;
}

const QUERY_PARAMS = [
  { param: 'project', type: 'string', defaultVal: 'required (query style)', desc: 'Scratch project ID or scratch.mit.edu / turbowarp.org URL.' },
  { param: 'turbo', type: 'boolean', defaultVal: 'false', desc: 'Enable Turbo Mode for faster block execution.' },
  { param: 'interpolation', type: 'boolean', defaultVal: 'false', desc: 'Smooth intermediate frame interpolation.' },
  { param: 'fps', type: 'integer', defaultVal: '30 (1–250)', desc: 'Target framerate per second.' },
  { param: 'hqPen', type: 'boolean', defaultVal: 'false', desc: 'Render pen strokes at display resolution.' },
  { param: 'autoplay', type: 'boolean', defaultVal: 'false', desc: 'Start the green flag automatically on page load.' },
  { param: 'greenFlag', type: 'boolean', defaultVal: 'true', desc: 'Show green flag control button.' },
  { param: 'stopAll', type: 'boolean', defaultVal: 'true', desc: 'Show stop all control button.' },
  { param: 'fullscreen', type: 'boolean', defaultVal: 'true', desc: 'Show fullscreen control button.' },
  { param: 'pause', type: 'boolean', defaultVal: 'false', desc: 'Show TurboWarp pause/resume button.' },
  { param: 'width', type: 'integer', defaultVal: '480 (1–4096)', desc: 'Custom stage width in pixels.' },
  { param: 'height', type: 'integer', defaultVal: '360 (1–4096)', desc: 'Custom stage height in pixels.' },
  { param: 'resize', type: 'enum', defaultVal: 'preserve-ratio', desc: 'preserve-ratio, stretch, or dynamic-resize.' },
  { param: 'username', type: 'string', defaultVal: 'player####', desc: 'Default value returned by the username block.' },
  { param: 'compiler', type: 'boolean', defaultVal: 'true', desc: 'Enable TurboWarp JavaScript compiler.' },
  { param: 'warpTimer', type: 'boolean', defaultVal: 'false', desc: 'Prevent infinite custom block loops from freezing.' },
  { param: 'fencing', type: 'boolean', defaultVal: 'true', desc: 'Keep sprites within stage bounds.' },
  { param: 'miscLimits', type: 'boolean', defaultVal: 'true', desc: 'Apply Scratch sound, rotation, and effect limits.' },
  { param: 'maxClones', type: 'integer', defaultVal: '300 (1–10000)', desc: 'Maximum allowed simultaneous clones.' },
  { param: 'bg / fg / accent', type: 'hex color', defaultVal: '#000000 / #ffffff / #ff4c4c', desc: 'Player loading and toolbar colors.' },
  { param: 'progressBar', type: 'boolean', defaultVal: 'true', desc: 'Display asset download progress bar.' },
  { param: 'loadingText', type: 'string', defaultVal: 'empty', desc: 'Optional custom message on the loading screen.' },
  { param: 'title', type: 'string', defaultVal: 'project title', desc: 'HTML document <title> and download filename base.' },
  { param: 'download', type: 'boolean', defaultVal: 'false', desc: 'When 1/true, sets Content-Disposition to attachment.' },
] as const;

export function ApiDocsView({ baseUrl }: ApiDocsViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadResult, setUploadResult] = useState<{
    filename: string;
    bytes: number;
    durationMs: number;
    blobUrl: string;
  } | null>(null);

  const handleFileUpload = async (file: File) => {
    setUploadError(null);
    if (uploadResult?.blobUrl) {
      URL.revokeObjectURL(uploadResult.blobUrl);
      setUploadResult(null);
    }

    if (!/\.(sb|sb2|sb3|json)$/i.test(file.name)) {
      setUploadError('Select a Scratch project file (.sb3, .sb2, .sb, or project.json).');
      return;
    }

    setUploading(true);
    try {
      const started = performance.now();
      const baseTitle = file.name.replace(/\.(sb3|sb2|sb|json)$/i, '');
      const res = await fetch(
        `${baseUrl}/api/pack?title=${encodeURIComponent(baseTitle)}&autoplay=true`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/octet-stream' },
          body: file,
        }
      );

      if (!res.ok) {
        const errPayload = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
        throw new Error(errPayload.error || `Packaging failed (HTTP ${res.status}).`);
      }

      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      const headerDuration = Number(res.headers.get('X-Smart-Pack-Duration-Ms'));

      setUploadResult({
        filename: `${baseTitle || 'packaged-project'}.html`,
        bytes: blob.size,
        durationMs: Number.isFinite(headerDuration) && headerDuration > 0
          ? headerDuration
          : Math.round(performance.now() - started),
        blobUrl,
      });
    } catch (err: any) {
      setUploadError(err?.message || 'Failed to package uploaded file.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0F172A]">
          REST API Reference
        </h1>
        <p className="mt-1.5 max-w-2xl text-sm text-[#525B6B]">
          Every packaging endpoint accepts HTTP requests without API keys and returns a standalone, playable HTML document compiled by TurboWarp Packager. For large projects (29 MB+ / 4,600+ blocks) that exceed serverless memory limits, use the included <code className="font-mono text-[#0F172A]">.github/workflows/pack.yml</code> workflow and <code className="font-mono text-[#0F172A]">pack.js</code> to publish directly to <code className="font-mono text-[#0F172A]">releases/latest/download/game.html</code>.
        </p>
      </div>

      {/* Endpoints overview */}
      <section aria-label="Endpoints" className="rounded-lg border border-[#E2E6ED] bg-[#FFFFFF] overflow-hidden">
        <div className="border-b border-[#E2E6ED] px-5 py-3.5">
          <h2 className="font-display text-base font-semibold text-[#0F172A]">Endpoints</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm border-collapse">
            <thead>
              <tr className="border-b border-[#E2E6ED] bg-[#FAFBFD] text-xs font-medium text-[#525B6B]">
                <th className="px-5 py-2.5">Method</th>
                <th className="px-5 py-2.5">Route</th>
                <th className="px-5 py-2.5">Returns</th>
                <th className="px-5 py-2.5">Description</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF0F4]">
              <tr>
                <td className="px-5 py-3 font-mono text-xs font-semibold text-[#15803D]">GET</td>
                <td className="px-5 py-3 font-mono text-xs text-[#0F172A]">/api/pack/:id.html</td>
                <td className="px-5 py-3 font-mono text-xs text-[#525B6B]">text/html</td>
                <td className="px-5 py-3 text-xs text-[#525B6B]">Fetch a shared Scratch project by ID and return packaged HTML.</td>
              </tr>
              <tr>
                <td className="px-5 py-3 font-mono text-xs font-semibold text-[#15803D]">GET</td>
                <td className="px-5 py-3 font-mono text-xs text-[#0F172A]">/api/pack?project=:id</td>
                <td className="px-5 py-3 font-mono text-xs text-[#525B6B]">text/html</td>
                <td className="px-5 py-3 text-xs text-[#525B6B]">Query-parameter equivalent; accepts numeric ID or Scratch/TurboWarp URL.</td>
              </tr>
              <tr>
                <td className="px-5 py-3 font-mono text-xs font-semibold text-[#B45309]">POST</td>
                <td className="px-5 py-3 font-mono text-xs text-[#0F172A]">/api/pack</td>
                <td className="px-5 py-3 font-mono text-xs text-[#525B6B]">text/html</td>
                <td className="px-5 py-3 text-xs text-[#525B6B]">Accepts JSON body <code className="font-mono">{`{ project, options }`}</code> or raw <code className="font-mono">.sb3/.sb2/.sb</code> bytes.</td>
              </tr>
              <tr>
                <td className="px-5 py-3 font-mono text-xs font-semibold text-[#15803D]">GET</td>
                <td className="px-5 py-3 font-mono text-xs text-[#0F172A]">/api/project-meta/:id</td>
                <td className="px-5 py-3 font-mono text-xs text-[#525B6B]">application/json</td>
                <td className="px-5 py-3 text-xs text-[#525B6B]">Returns title, author, thumbnail, and stats via TurboWarp Trampoline.</td>
              </tr>
              <tr>
                <td className="px-5 py-3 font-mono text-xs font-semibold text-[#15803D]">GET</td>
                <td className="px-5 py-3 font-mono text-xs text-[#0F172A]">/api/health</td>
                <td className="px-5 py-3 font-mono text-xs text-[#525B6B]">application/json</td>
                <td className="px-5 py-3 text-xs text-[#525B6B]">Reports packager engine version, output format, and defaults.</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* Local .sb3 upload test against POST /api/pack */}
      <section aria-label="Upload project file" className="rounded-lg border border-[#E2E6ED] bg-[#FFFFFF] p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-[#0F172A]">
              Try POST /api/pack with a local project file
            </h2>
            <p className="mt-0.5 text-xs text-[#525B6B]">
              Send raw <code className="font-mono">.sb3</code>, <code className="font-mono">.sb2</code>, <code className="font-mono">.sb</code>, or <code className="font-mono">project.json</code> bytes (up to 40 MB) to compile an HTML download directly.
            </p>
          </div>
          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".sb,.sb2,.sb3,.json"
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  void handleFileUpload(file);
                }
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              className="inline-flex items-center gap-2 rounded-md border border-[#CBD5E1] bg-white px-4 py-2 text-sm font-medium text-[#0F172A] hover:bg-[#F7F8FA] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {uploading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Compiling...
                </>
              ) : (
                <>
                  <Upload className="h-4 w-4" aria-hidden="true" />
                  Upload & Pack HTML
                </>
              )}
            </button>
          </div>
        </div>

        {uploadError && (
          <p className="text-sm text-[#B91C1C]" role="alert">{uploadError}</p>
        )}

        {uploadResult && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E6ED] pt-3.5 text-xs">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono tabular-nums text-[#525B6B]">
              <span className="font-semibold text-[#15803D]">HTTP 200 OK</span>
              <span aria-hidden="true">·</span>
              <span className="text-[#0F172A]">{uploadResult.filename}</span>
              <span aria-hidden="true">·</span>
              <span>{formatBytes(uploadResult.bytes)}</span>
              <span aria-hidden="true">·</span>
              <span>{uploadResult.durationMs} ms</span>
            </div>
            <a
              href={uploadResult.blobUrl}
              download={uploadResult.filename}
              className="inline-flex items-center gap-1.5 font-semibold text-[#C23822] hover:text-[#A62C19]"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Download packaged HTML
            </a>
          </div>
        )}
      </section>

      {/* Query Parameters Reference */}
      <section aria-label="Query parameters" className="rounded-lg border border-[#E2E6ED] bg-[#FFFFFF] overflow-hidden">
        <div className="border-b border-[#E2E6ED] px-5 py-3.5">
          <h2 className="font-display text-base font-semibold text-[#0F172A]">Query Parameters</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm border-collapse">
            <thead>
              <tr className="border-b border-[#E2E6ED] bg-[#FAFBFD] text-xs font-medium text-[#525B6B]">
                <th className="px-5 py-2.5">Parameter</th>
                <th className="px-5 py-2.5">Type</th>
                <th className="px-5 py-2.5">Default</th>
                <th className="px-5 py-2.5">Description</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF0F4]">
              {QUERY_PARAMS.map((row) => (
                <tr key={row.param}>
                  <td className="px-5 py-2.5 font-mono text-xs font-medium text-[#0F172A] whitespace-nowrap">
                    {row.param}
                  </td>
                  <td className="px-5 py-2.5 font-mono text-xs text-[#525B6B] whitespace-nowrap">
                    {row.type}
                  </td>
                  <td className="px-5 py-2.5 font-mono text-xs text-[#525B6B] whitespace-nowrap tabular-nums">
                    {row.defaultVal}
                  </td>
                  <td className="px-5 py-2.5 text-xs text-[#525B6B]">
                    {row.desc}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
