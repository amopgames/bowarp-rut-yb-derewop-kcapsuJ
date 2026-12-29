import {
  type PackOptions,
  type ProjectMeta,
  parseProjectInput,
  sanitizeFilename,
  serializeOptionsToParams,
} from '../../src/shared/smartPack.ts';
import type { SmartPackEnv } from '../_types.ts';
import { getEdgeCache, isCloudflareRuntime } from './http.ts';

export const MAX_UPLOAD_BYTES = 40 * 1024 * 1024;
export const MAX_FETCH_BYTES = 50 * 1024 * 1024;
export const MAX_CONCURRENT_JOBS = 4;

const IN_MEMORY_CACHE_MAX_ENTRIES = 12;
const IN_MEMORY_CACHE_MAX_BYTES = 80 * 1024 * 1024;
const CACHE_TTL_SECONDS = 300;
const IN_MEMORY_TTL_MS = 10 * 60 * 1000;

export class SmartPackError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 500) {
    super(message);
    this.name = 'SmartPackError';
    this.statusCode = statusCode;
  }
}

interface TurboWarpModule {
  Packager: new () => {
    project: unknown;
    options: Record<string, any>;
    package: () => Promise<{ data: Uint8Array; filename: string; mimeType?: string }>;
  };
  loadProject: (data: ArrayBuffer | Uint8Array) => Promise<{
    title?: string;
    type?: string;
  }>;
}

let packagerModulePromise: Promise<TurboWarpModule> | null = null;

async function getTurboWarpPackager(): Promise<TurboWarpModule> {
  if (!packagerModulePromise) {
    packagerModulePromise = import('@turbowarp/packager').then((mod: any) => {
      const resolved = mod?.Packager ? mod : mod?.default;
      if (!resolved || !resolved.Packager || !resolved.loadProject) {
        throw new SmartPackError('Could not initialize @turbowarp/packager exports.', 500);
      }
      return resolved as TurboWarpModule;
    });
  }
  return packagerModulePromise;
}

interface MemoryCacheEntry {
  data: Uint8Array;
  filename: string;
  title: string;
  projectId: string;
  createdAt: number;
}

const memoryCache = new Map<string, MemoryCacheEntry>();
let memoryCacheBytes = 0;

function evictMemoryCache(): void {
  const now = Date.now();
  for (const [key, entry] of memoryCache.entries()) {
    if (now - entry.createdAt > IN_MEMORY_TTL_MS) {
      memoryCacheBytes -= entry.data.byteLength;
      memoryCache.delete(key);
    }
  }
  while (memoryCache.size > IN_MEMORY_CACHE_MAX_ENTRIES || memoryCacheBytes > IN_MEMORY_CACHE_MAX_BYTES) {
    const oldestKey = memoryCache.keys().next().value;
    if (!oldestKey) break;
    const removed = memoryCache.get(oldestKey);
    if (removed) memoryCacheBytes -= removed.data.byteLength;
    memoryCache.delete(oldestKey);
  }
}

function getMemoryCache(key: string): MemoryCacheEntry | null {
  const entry = memoryCache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.createdAt > IN_MEMORY_TTL_MS) {
    memoryCacheBytes -= entry.data.byteLength;
    memoryCache.delete(key);
    return null;
  }
  memoryCache.delete(key);
  memoryCache.set(key, entry);
  return entry;
}

function setMemoryCache(key: string, entry: MemoryCacheEntry): void {
  if (entry.data.byteLength > IN_MEMORY_CACHE_MAX_BYTES / 2) return;
  const existing = memoryCache.get(key);
  if (existing) memoryCacheBytes -= existing.data.byteLength;
  memoryCache.set(key, entry);
  memoryCacheBytes += entry.data.byteLength;
  evictMemoryCache();
}

let activeJobs = 0;

export function getActiveJobsCount(): number {
  return activeJobs;
}

async function withJobSlot<T>(fn: () => Promise<T>): Promise<T> {
  if (activeJobs >= MAX_CONCURRENT_JOBS) {
    throw new SmartPackError(
      'Packager is busy handling other builds. Please retry in a few seconds.',
      429
    );
  }
  activeJobs += 1;
  try {
    return await fn();
  } finally {
    activeJobs -= 1;
  }
}

export async function fetchProjectMetadata(projectId: string): Promise<{
  meta: ProjectMeta;
  projectToken: string | null;
}> {
  const safeId = encodeURIComponent(projectId);
  const res = await fetch(`https://trampoline.turbowarp.org/api/projects/${safeId}`, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(12000),
  });

  if (res.status === 404) {
    throw new SmartPackError(`Scratch project ${projectId} was not found or is not shared.`, 404);
  }
  if (!res.ok) {
    throw new SmartPackError(
      `Failed to fetch project metadata (upstream HTTP ${res.status}).`,
      502
    );
  }

  const raw = (await res.json()) as Record<string, any>;
  const authorObj = raw.author && typeof raw.author === 'object' ? raw.author : {};
  const statsObj = raw.stats && typeof raw.stats === 'object' ? raw.stats : {};
  const historyObj = raw.history && typeof raw.history === 'object' ? raw.history : {};

  const imageUrl =
    typeof raw.image === 'string' && /^https?:\/\//i.test(raw.image)
      ? raw.image
      : `https://cdn2.scratch.mit.edu/get_image/project/${safeId}_480x360.png`;

  return {
    meta: {
      id: projectId,
      title:
        typeof raw.title === 'string' && raw.title.trim()
          ? raw.title.trim()
          : `Project ${projectId}`,
      author: typeof authorObj.username === 'string' ? authorObj.username : 'Unknown',
      instructions: typeof raw.instructions === 'string' ? raw.instructions.slice(0, 600) : '',
      description: typeof raw.description === 'string' ? raw.description.slice(0, 600) : '',
      image: imageUrl,
      views: Number(statsObj.views) || 0,
      loves: Number(statsObj.loves) || 0,
      favorites: Number(statsObj.favorites) || 0,
      remixes: Number(statsObj.remixes) || 0,
      modified: typeof historyObj.modified === 'string' ? historyObj.modified : '',
    },
    projectToken: typeof raw.project_token === 'string' ? raw.project_token : null,
  };
}

export async function fetchScratchProjectBytes(
  projectId: string,
  token: string | null
): Promise<Uint8Array> {
  const safeId = encodeURIComponent(projectId);
  const url = token
    ? `https://projects.scratch.mit.edu/${safeId}?token=${encodeURIComponent(token)}`
    : `https://projects.scratch.mit.edu/${safeId}`;

  const res = await fetch(url, {
    signal: AbortSignal.timeout(20000),
  });

  if (res.status === 404 || res.status === 403) {
    throw new SmartPackError(
      `Project ${projectId} data could not be accessed (HTTP ${res.status}).`,
      404
    );
  }
  if (!res.ok) {
    throw new SmartPackError(
      `Failed to download Scratch project data (upstream HTTP ${res.status}).`,
      502
    );
  }

  const contentLength = Number(res.headers.get('content-length') || 0);
  if (contentLength > MAX_FETCH_BYTES) {
    throw new SmartPackError('Project payload exceeds the 50 MB server limit.', 413);
  }

  const arrayBuffer = await res.arrayBuffer();
  if (arrayBuffer.byteLength > MAX_FETCH_BYTES) {
    throw new SmartPackError('Project payload exceeds the 50 MB server limit.', 413);
  }

  return new Uint8Array(arrayBuffer);
}

function applyOptionsToPackager(
  packager: InstanceType<TurboWarpModule['Packager']>,
  options: PackOptions,
  projectId: string,
  resolvedTitle: string
): void {
  packager.options.target = 'html';
  packager.options.packagedRuntime = true;
  packager.options.turbo = options.turbo;
  packager.options.interpolation = options.interpolation;
  packager.options.framerate = options.framerate;
  packager.options.highQualityPen = options.highQualityPen;
  packager.options.autoplay = options.autoplay;
  packager.options.stageWidth = options.stageWidth;
  packager.options.stageHeight = options.stageHeight;
  packager.options.resizeMode = options.resizeMode;
  packager.options.username = options.username;
  packager.options.fencing = options.fencing;
  packager.options.miscLimits = options.miscLimits;
  packager.options.maxClones = options.maxClones;
  packager.options.projectId = projectId;

  packager.options.controls = {
    greenFlag: { enabled: options.greenFlag },
    stopAll: { enabled: options.stopAll },
    fullscreen: { enabled: options.fullscreen },
    pause: { enabled: options.pause },
  };

  packager.options.compiler = {
    enabled: options.compiler,
    warpTimer: options.warpTimer,
  };

  packager.options.appearance = {
    background: options.background,
    foreground: options.foreground,
    accent: options.accent,
  };

  packager.options.loadingScreen = {
    progressBar: options.progressBar,
    text: options.loadingText,
    imageMode: 'normal',
    image: null,
  };

  packager.options.app.windowTitle =
    options.title.trim() || resolvedTitle || `Project ${projectId || 'Smart Pack'}`;
}

export async function compileBytesToHtml(
  projectBytes: Uint8Array,
  options: PackOptions,
  projectId: string,
  fallbackTitle: string
): Promise<{ data: Uint8Array; filename: string; title: string }> {
  const tw = await getTurboWarpPackager();
  const loaded = await tw.loadProject(projectBytes);
  const packager = new tw.Packager();
  packager.project = loaded;

  const resolvedTitle =
    options.title.trim() || fallbackTitle || loaded.title || `Project ${projectId || 'Smart Pack'}`;
  applyOptionsToPackager(packager, options, projectId, resolvedTitle);

  const result = await packager.package();
  const filename = sanitizeFilename(resolvedTitle, projectId || 'upload');
  return {
    data: new Uint8Array(result.data),
    filename,
    title: resolvedTitle,
  };
}

export function buildHtmlResponse(
  payload: { data: Uint8Array; filename: string; title: string; projectId: string },
  download: boolean,
  durationMs: number,
  cacheStatus: 'HIT' | 'MISS' | 'BYPASS'
): Response {
  const disposition = download ? 'attachment' : 'inline';
  const safeAsciiName = payload.filename.replace(/["\\\r\n]/g, '');

  const headers = new Headers({
    'Content-Type': 'text/html; charset=utf-8',
    'Content-Disposition': `${disposition}; filename="${safeAsciiName}"`,
    'Content-Length': String(payload.data.byteLength),
    'X-Content-Type-Options': 'nosniff',
    'X-Smart-Pack-Engine': 'turbowarp-packager',
    'X-Smart-Pack-Project-Id': payload.projectId,
    'X-Smart-Pack-Title': encodeURIComponent(payload.title),
    'X-Smart-Pack-Duration-Ms': String(durationMs),
    'X-Smart-Pack-Cache': cacheStatus,
    'X-Smart-Pack-Runtime': isCloudflareRuntime() ? 'cloudflare' : 'node',
    'Cache-Control':
      cacheStatus === 'BYPASS'
        ? 'no-store'
        : `public, max-age=${CACHE_TTL_SECONDS}, s-maxage=${CACHE_TTL_SECONDS}`,
  });

  // Ensure a clean ArrayBuffer slice for Web Response body compatibility
  const copy = payload.data.byteOffset === 0 && payload.data.byteLength === payload.data.buffer.byteLength
    ? payload.data
    : payload.data.slice();

  return new Response(copy as BodyInit, { status: 200, headers });
}

function validateUpstreamBase(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new SmartPackError('PACKAGER_UPSTREAM_URL is not a valid URL.', 500);
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new SmartPackError('PACKAGER_UPSTREAM_URL must use http or https.', 500);
  }
  return parsed;
}

async function proxyToUpstreamPackager(
  env: SmartPackEnv,
  projectId: string,
  options: PackOptions
): Promise<Response | null> {
  if (!env.PACKAGER_UPSTREAM_URL) return null;
  const upstreamBase = validateUpstreamBase(env.PACKAGER_UPSTREAM_URL);
  const params = serializeOptionsToParams(options);
  const qs = params.toString();
  const targetUrl = new URL(
    `/api/pack/${encodeURIComponent(projectId)}.html${qs ? `?${qs}` : ''}`,
    upstreamBase
  );

  const res = await fetch(targetUrl.toString(), {
    signal: AbortSignal.timeout(25000),
  });
  const headers = new Headers(res.headers);
  headers.set('X-Smart-Pack-Runtime', 'cloudflare-proxy');
  return new Response(res.body, {
    status: res.status,
    statusText: res.statusText,
    headers,
  });
}

export function buildCacheKey(projectId: string, options: PackOptions): string {
  const { download: _download, ...cacheableOptions } = options;
  return `${projectId}:${JSON.stringify(cacheableOptions)}`;
}

export async function packageProjectById(
  rawProject: string,
  options: PackOptions,
  env: SmartPackEnv,
  waitUntil?: (promise: Promise<unknown>) => void,
  requestUrl?: string
): Promise<Response> {
  const parsed = parseProjectInput(rawProject);
  if (!parsed.ok) {
    throw new SmartPackError(parsed.error, 400);
  }

  const startedAt = Date.now();
  const cacheKey = buildCacheKey(parsed.projectId, options);
  const edgeCache = getEdgeCache();
  const edgeCacheUrl = requestUrl
    ? `${new URL(requestUrl).origin}/__smart_pack_cache/${encodeURIComponent(cacheKey)}`
    : null;

  // 1. Check Cloudflare Edge Cache API first
  if (edgeCache && edgeCacheUrl) {
    const cachedEdge = await edgeCache.match(edgeCacheUrl);
    if (cachedEdge) {
      const headers = new Headers(cachedEdge.headers);
      const filename =
        headers.get('X-Smart-Pack-Filename') || `project-${parsed.projectId}.html`;
      const disposition = options.download ? 'attachment' : 'inline';
      headers.set('Content-Disposition', `${disposition}; filename="${filename}"`);
      headers.set('X-Smart-Pack-Cache', 'HIT');
      headers.set('X-Smart-Pack-Duration-Ms', String(Date.now() - startedAt));
      return new Response(cachedEdge.body, { status: 200, headers });
    }
  }

  // 2. Check optional Cloudflare KV binding
  if (env.SMART_PACK_CACHE) {
    const kvBytes = await env.SMART_PACK_CACHE.get(cacheKey, 'arrayBuffer');
    if (kvBytes) {
      const filename = sanitizeFilename(options.title, parsed.projectId);
      return buildHtmlResponse(
        {
          data: new Uint8Array(kvBytes),
          filename,
          title: options.title || `Project ${parsed.projectId}`,
          projectId: parsed.projectId,
        },
        options.download,
        Date.now() - startedAt,
        'HIT'
      );
    }
  }

  // 3. Check in-memory LRU cache (fast path for Node / warm isolates)
  const memHit = getMemoryCache(cacheKey);
  if (memHit) {
    return buildHtmlResponse(memHit, options.download, Date.now() - startedAt, 'HIT');
  }

  // 4. Optional upstream proxy (recommended on Cloudflare free tier)
  const proxied = await proxyToUpstreamPackager(env, parsed.projectId, options);
  if (proxied) {
    if (proxied.ok && edgeCache && edgeCacheUrl && waitUntil) {
      waitUntil(edgeCache.put(edgeCacheUrl, proxied.clone()));
    }
    return proxied;
  }

  // 5. Compile locally with @turbowarp/packager
  const compiled = await withJobSlot(async () => {
    const { meta, projectToken } = await fetchProjectMetadata(parsed.projectId);
    const bytes = await fetchScratchProjectBytes(parsed.projectId, projectToken);
    const out = await compileBytesToHtml(bytes, options, parsed.projectId, meta.title);
    return {
      ...out,
      projectId: parsed.projectId,
      createdAt: Date.now(),
    };
  });

  setMemoryCache(cacheKey, compiled);

  const response = buildHtmlResponse(
    compiled,
    options.download,
    Date.now() - startedAt,
    'MISS'
  );

  // Store asynchronously in Cloudflare Edge Cache & KV without blocking the response
  if (edgeCache && edgeCacheUrl) {
    const cacheableHeaders = new Headers(response.headers);
    cacheableHeaders.set('X-Smart-Pack-Filename', compiled.filename);
    const cachePromise = edgeCache.put(
      edgeCacheUrl,
      new Response(compiled.data.slice() as BodyInit, {
        status: 200,
        headers: cacheableHeaders,
      })
    );
    if (waitUntil) waitUntil(cachePromise);
    else void cachePromise;
  }

  if (env.SMART_PACK_CACHE) {
    const kvPromise = env.SMART_PACK_CACHE.put(cacheKey, compiled.data.slice(), {
      expirationTtl: CACHE_TTL_SECONDS,
    });
    if (waitUntil) waitUntil(kvPromise);
    else void kvPromise;
  }

  return response;
}

export async function packageUploadedBytes(
  bytes: Uint8Array,
  options: PackOptions,
  env: SmartPackEnv
): Promise<Response> {
  if (bytes.byteLength === 0) {
    throw new SmartPackError('Uploaded project file is empty.', 400);
  }
  if (bytes.byteLength > MAX_UPLOAD_BYTES) {
    throw new SmartPackError('Uploaded project file exceeds the 40 MB server limit.', 413);
  }

  const startedAt = Date.now();

  if (env.PACKAGER_UPSTREAM_URL) {
    const upstreamBase = validateUpstreamBase(env.PACKAGER_UPSTREAM_URL);
    const qs = serializeOptionsToParams(options).toString();
    const targetUrl = new URL(`/api/pack${qs ? `?${qs}` : ''}`, upstreamBase);
    const res = await fetch(targetUrl.toString(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: bytes.slice() as BodyInit,
      signal: AbortSignal.timeout(25000),
    });
    const headers = new Headers(res.headers);
    headers.set('X-Smart-Pack-Runtime', 'cloudflare-proxy');
    return new Response(res.body, {
      status: res.status,
      statusText: res.statusText,
      headers,
    });
  }

  const fallbackTitle = options.title.trim() || 'Uploaded Project';
  const compiled = await withJobSlot(() =>
    compileBytesToHtml(bytes, options, 'upload', fallbackTitle)
  );
  return buildHtmlResponse(
    { ...compiled, projectId: 'upload' },
    options.download,
    Date.now() - startedAt,
    'BYPASS'
  );
}
