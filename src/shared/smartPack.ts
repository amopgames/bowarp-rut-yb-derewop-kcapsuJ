export type ResizeMode = 'preserve-ratio' | 'stretch' | 'dynamic-resize';
export type UrlStyle = 'path' | 'query';

export interface PackOptions {
  turbo: boolean;
  interpolation: boolean;
  framerate: number;
  highQualityPen: boolean;
  autoplay: boolean;
  greenFlag: boolean;
  stopAll: boolean;
  fullscreen: boolean;
  pause: boolean;
  stageWidth: number;
  stageHeight: number;
  resizeMode: ResizeMode;
  username: string;
  compiler: boolean;
  warpTimer: boolean;
  fencing: boolean;
  miscLimits: boolean;
  maxClones: number;
  background: string;
  foreground: string;
  accent: string;
  progressBar: boolean;
  loadingText: string;
  title: string;
  download: boolean;
}

export const DEFAULT_PACK_OPTIONS: PackOptions = {
  turbo: false,
  interpolation: false,
  framerate: 30,
  highQualityPen: false,
  autoplay: false,
  greenFlag: true,
  stopAll: true,
  fullscreen: true,
  pause: false,
  stageWidth: 480,
  stageHeight: 360,
  resizeMode: 'preserve-ratio',
  username: 'player####',
  compiler: true,
  warpTimer: false,
  fencing: true,
  miscLimits: true,
  maxClones: 300,
  background: '#000000',
  foreground: '#ffffff',
  accent: '#ff4c4c',
  progressBar: true,
  loadingText: '',
  title: '',
  download: false,
};

export interface ParsedProjectInput {
  ok: true;
  projectId: string;
  source: 'id' | 'scratch-url' | 'turbowarp-url';
}

export interface ParsedProjectError {
  ok: false;
  error: string;
}

export type ParseProjectResult = ParsedProjectInput | ParsedProjectError;

const ALLOWED_PROJECT_HOSTS = new Map<string, 'scratch-url' | 'turbowarp-url'>([
  ['scratch.mit.edu', 'scratch-url'],
  ['www.scratch.mit.edu', 'scratch-url'],
  ['turbowarp.org', 'turbowarp-url'],
  ['www.turbowarp.org', 'turbowarp-url'],
]);

const PROJECT_ID_RE = /^[1-9]\d{0,14}$/;
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

export function parseProjectInput(raw: string): ParseProjectResult {
  const trimmed = raw.trim();
  if (!trimmed) {
    return {
      ok: false,
      error: 'Enter a Scratch project ID or a scratch.mit.edu / turbowarp.org project URL.',
    };
  }

  // Strip optional trailing .html for path-based API inputs like "104.html"
  const withoutHtml = trimmed.endsWith('.html') ? trimmed.slice(0, -5) : trimmed;

  if (/^\d+$/.test(withoutHtml)) {
    if (!PROJECT_ID_RE.test(withoutHtml)) {
      return {
        ok: false,
        error: 'Project ID must be a positive number between 1 and 999999999999999.',
      };
    }
    return { ok: true, projectId: withoutHtml, source: 'id' };
  }

  // Try parsing as a URL (allow missing protocol only for known hosts)
  const candidate = /^(scratch\.mit\.edu|www\.scratch\.mit\.edu|turbowarp\.org|www\.turbowarp\.org)\//i.test(
    trimmed
  )
    ? `https://${trimmed}`
    : trimmed;

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return {
      ok: false,
      error: 'Unrecognized input. Paste a numeric ID (e.g. 104) or a full Scratch/TurboWarp URL.',
    };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return {
      ok: false,
      error: 'Only http and https project URLs are allowed.',
    };
  }

  const hostType = ALLOWED_PROJECT_HOSTS.get(parsed.hostname.toLowerCase());
  if (!hostType) {
    return {
      ok: false,
      error: 'Only scratch.mit.edu and turbowarp.org project URLs are supported.',
    };
  }

  let match: RegExpMatchArray | null = null;
  if (hostType === 'scratch-url') {
    match = parsed.pathname.match(/^\/projects\/(\d+)(?:\/|$)/);
  } else {
    match = parsed.pathname.match(/^\/(\d+)(?:\/|$)/);
  }

  if (!match || !PROJECT_ID_RE.test(match[1])) {
    return {
      ok: false,
      error: 'Could not find a valid numeric project ID in that URL.',
    };
  }

  return { ok: true, projectId: match[1], source: hostType };
}

function parseBool(value: unknown, fallback: boolean): boolean {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (normalized === 'true' || normalized === '1' || normalized === 'yes') return true;
    if (normalized === 'false' || normalized === '0' || normalized === 'no') return false;
  }
  return fallback;
}

function parseClampedInt(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.min(max, Math.max(min, Math.round(value)));
  }
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) {
      return Math.min(max, Math.max(min, Math.round(parsed)));
    }
  }
  return fallback;
}

function parseHexColor(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  const normalized = trimmed.startsWith('#') ? trimmed : `#${trimmed}`;
  if (HEX_COLOR_RE.test(normalized)) {
    return normalized.toLowerCase();
  }
  return fallback;
}

function parseResizeMode(value: unknown, fallback: ResizeMode): ResizeMode {
  if (value === 'preserve-ratio' || value === 'stretch' || value === 'dynamic-resize') {
    return value;
  }
  return fallback;
}

function parseSafeText(value: unknown, maxLength: number, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  return value.replace(/[\u0000-\u001F\u007F]/g, '').slice(0, maxLength);
}

export function parsePackOptionsFromQuery(query: Record<string, unknown>): PackOptions {
  const d = DEFAULT_PACK_OPTIONS;
  return {
    turbo: parseBool(query.turbo, d.turbo),
    interpolation: parseBool(query.interpolation, d.interpolation),
    framerate: parseClampedInt(query.fps ?? query.framerate, 1, 250, d.framerate),
    highQualityPen: parseBool(query.hqPen ?? query.highQualityPen, d.highQualityPen),
    autoplay: parseBool(query.autoplay, d.autoplay),
    greenFlag: parseBool(query.greenFlag, d.greenFlag),
    stopAll: parseBool(query.stopAll, d.stopAll),
    fullscreen: parseBool(query.fullscreen, d.fullscreen),
    pause: parseBool(query.pause, d.pause),
    stageWidth: parseClampedInt(query.width ?? query.stageWidth, 1, 4096, d.stageWidth),
    stageHeight: parseClampedInt(query.height ?? query.stageHeight, 1, 4096, d.stageHeight),
    resizeMode: parseResizeMode(query.resize ?? query.resizeMode, d.resizeMode),
    username: parseSafeText(query.username, 64, d.username) || d.username,
    compiler: parseBool(query.compiler, d.compiler),
    warpTimer: parseBool(query.warpTimer, d.warpTimer),
    fencing: parseBool(query.fencing, d.fencing),
    miscLimits: parseBool(query.miscLimits, d.miscLimits),
    maxClones: parseClampedInt(query.maxClones, 1, 10000, d.maxClones),
    background: parseHexColor(query.bg ?? query.background, d.background),
    foreground: parseHexColor(query.fg ?? query.foreground, d.foreground),
    accent: parseHexColor(query.accent, d.accent),
    progressBar: parseBool(query.progressBar, d.progressBar),
    loadingText: parseSafeText(query.loadingText, 120, d.loadingText),
    title: parseSafeText(query.title, 120, d.title),
    download: parseBool(query.download, d.download),
  };
}

export function serializeOptionsToParams(options: PackOptions): URLSearchParams {
  const params = new URLSearchParams();
  const d = DEFAULT_PACK_OPTIONS;

  if (options.turbo !== d.turbo) params.set('turbo', String(options.turbo));
  if (options.interpolation !== d.interpolation) params.set('interpolation', String(options.interpolation));
  if (options.framerate !== d.framerate) params.set('fps', String(options.framerate));
  if (options.highQualityPen !== d.highQualityPen) params.set('hqPen', String(options.highQualityPen));
  if (options.autoplay !== d.autoplay) params.set('autoplay', String(options.autoplay));
  if (options.greenFlag !== d.greenFlag) params.set('greenFlag', String(options.greenFlag));
  if (options.stopAll !== d.stopAll) params.set('stopAll', String(options.stopAll));
  if (options.fullscreen !== d.fullscreen) params.set('fullscreen', String(options.fullscreen));
  if (options.pause !== d.pause) params.set('pause', String(options.pause));
  if (options.stageWidth !== d.stageWidth) params.set('width', String(options.stageWidth));
  if (options.stageHeight !== d.stageHeight) params.set('height', String(options.stageHeight));
  if (options.resizeMode !== d.resizeMode) params.set('resize', options.resizeMode);
  if (options.username !== d.username && options.username.trim()) {
    params.set('username', options.username.trim());
  }
  if (options.compiler !== d.compiler) params.set('compiler', String(options.compiler));
  if (options.warpTimer !== d.warpTimer) params.set('warpTimer', String(options.warpTimer));
  if (options.fencing !== d.fencing) params.set('fencing', String(options.fencing));
  if (options.miscLimits !== d.miscLimits) params.set('miscLimits', String(options.miscLimits));
  if (options.maxClones !== d.maxClones) params.set('maxClones', String(options.maxClones));
  if (options.background.toLowerCase() !== d.background) {
    params.set('bg', options.background.toLowerCase());
  }
  if (options.foreground.toLowerCase() !== d.foreground) {
    params.set('fg', options.foreground.toLowerCase());
  }
  if (options.accent.toLowerCase() !== d.accent) {
    params.set('accent', options.accent.toLowerCase());
  }
  if (options.progressBar !== d.progressBar) params.set('progressBar', String(options.progressBar));
  if (options.loadingText.trim()) params.set('loadingText', options.loadingText.trim());
  if (options.title.trim()) params.set('title', options.title.trim());
  if (options.download !== d.download) params.set('download', '1');

  return params;
}

export function buildApiUrl(
  baseUrl: string,
  projectId: string,
  options: PackOptions,
  style: UrlStyle = 'path'
): string {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const params = serializeOptionsToParams(options);

  if (style === 'query') {
    const ordered = new URLSearchParams();
    ordered.set('project', projectId);
    params.forEach((val, key) => ordered.set(key, val));
    return `${cleanBase}/api/pack?${ordered.toString()}`;
  }

  const qs = params.toString();
  return qs
    ? `${cleanBase}/api/pack/${encodeURIComponent(projectId)}.html?${qs}`
    : `${cleanBase}/api/pack/${encodeURIComponent(projectId)}.html`;
}

export function countModifiedOptions(options: PackOptions): number {
  const params = serializeOptionsToParams(options);
  let count = 0;
  params.forEach(() => {
    count += 1;
  });
  return count;
}

export function sanitizeFilename(title: string, fallbackId: string): string {
  const cleaned = title
    .replace(/[^\w\s.-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[.-]+|[.-]+$/g, '')
    .slice(0, 80);
  const base = cleaned || `project-${fallbackId}`;
  return base.toLowerCase().endsWith('.html') ? base : `${base}.html`;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(2)} MB`;
}

export interface CodeSnippets {
  curl: string;
  javascript: string;
  python: string;
  iframe: string;
}

export function buildCodeSnippets(
  apiUrl: string,
  projectId: string,
  options: PackOptions
): CodeSnippets {
  const safeFile = sanitizeFilename(options.title, projectId);
  const previewUrl = apiUrl.replace(/([?&])download=1(&|$)/, (_, sep, end) =>
    end ? sep : ''
  );

  return {
    curl: `curl -L "${apiUrl}" -o "${safeFile}"`,
    javascript: `const response = await fetch("${apiUrl}");\nif (!response.ok) throw new Error(\`HTTP \${response.status}\`);\nconst html = await response.text();\n\n// Trigger a browser download of the packaged HTML file\nconst blob = new Blob([html], { type: "text/html" });\nconst link = Object.assign(document.createElement("a"), {\n  href: URL.createObjectURL(blob),\n  download: "${safeFile}",\n});\nlink.click();`,
    python: `import requests\n\nurl = "${apiUrl}"\nres = requests.get(url, timeout=30)\nres.raise_for_status()\n\nwith open("${safeFile}", "wb") as f:\n    f.write(res.content)\nprint(f"Saved {len(res.content)} bytes to ${safeFile}")`,
    iframe: `<iframe\n  src="${previewUrl}"\n  width="${options.stageWidth}"\n  height="${options.stageHeight}"\n  allow="autoplay; fullscreen; gamepad"\n  style="border: 0; border-radius: 8px; overflow: hidden;"\n  loading="lazy"\n></iframe>`,
  };
}

export interface ProjectMeta {
  id: string;
  title: string;
  author: string;
  instructions: string;
  description: string;
  image: string;
  views: number;
  loves: number;
  favorites: number;
  remixes: number;
  modified: string;
}

export interface SavedLinkEntry {
  id: string;
  projectId: string;
  projectTitle: string;
  author: string;
  apiUrl: string;
  urlStyle: UrlStyle;
  options: PackOptions;
  savedAt: string;
}

export const DEFAULT_GITHUB_ASSET = 'game.html';
const GITHUB_SLUG_RE = /^[a-zA-Z0-9._-]+$/;

export function sanitizeGitHubSegment(raw: string, placeholder: string): string {
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9._-]/g, '');
  return cleaned && GITHUB_SLUG_RE.test(cleaned) ? cleaned : placeholder;
}

export function buildGitHubReleaseUrl(
  owner: string,
  repo: string,
  assetName: string = DEFAULT_GITHUB_ASSET
): string {
  const safeOwner = sanitizeGitHubSegment(owner, '<OWNER>');
  const safeRepo = sanitizeGitHubSegment(repo, '<REPO>');
  const safeAsset = sanitizeGitHubSegment(assetName, DEFAULT_GITHUB_ASSET);
  return `https://github.com/${safeOwner}/${safeRepo}/releases/latest/download/${safeAsset}`;
}

export function buildWorkflowDispatchCurl(
  owner: string,
  repo: string,
  projectId: string
): string {
  const safeOwner = sanitizeGitHubSegment(owner, '<OWNER>');
  const safeRepo = sanitizeGitHubSegment(repo, '<REPO>');
  const safeProject = /^\d+$/.test(projectId.trim()) ? projectId.trim() : '1374399929';
  return `curl -X POST \\\n  -H "Accept: application/vnd.github+json" \\\n  -H "Authorization: Bearer <GITHUB_TOKEN>" \\\n  https://api.github.com/repos/${safeOwner}/${safeRepo}/actions/workflows/pack.yml/dispatches \\\n  -d '{"ref":"main","inputs":{"project_id":"${safeProject}"}}'`;
}

export const SAMPLE_PROJECTS = [
  {
    id: '1374399929',
    label: 'Shapewars DYNAMIC',
    note: 'Large 29 MB+ project (GitHub Actions build)',
  },
  {
    id: '104',
    label: 'Weekend',
    note: 'Classic Scratch animation',
  },
  {
    id: '60917032',
    label: 'Appel',
    note: 'Popular platformer by griffpatch',
  },
  {
    id: '10128407',
    label: 'Paper Minecraft',
    note: 'Large sandbox project',
  },
] as const;
