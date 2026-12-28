import express, { type Request, type Response } from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';
import {
  DEFAULT_PACK_OPTIONS,
  type PackOptions,
  type ProjectMeta,
  parsePackOptionsFromQuery,
  parseProjectInput,
  sanitizeFilename,
} from './src/shared/smartPack.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Limits for safe resource usage
const MAX_UPLOAD_BYTES = 40 * 1024 * 1024;
const MAX_FETCH_BYTES = 50 * 1024 * 1024;
const MAX_CONCURRENT_JOBS = 4;
const CACHE_MAX_ENTRIES = 12;
const CACHE_MAX_TOTAL_BYTES = 80 * 1024 * 1024;
const CACHE_TTL_MS = 10 * 60 * 1000;

interface TurboWarpModule {
  Packager: new () => {
    project: unknown;
    options: Record<string, any>;
    package: () => Promise<{ data: Uint8Array; filename: string; mimeType?: string }>;
  };
  loadProject: (data: Buffer | ArrayBuffer | Uint8Array) => Promise<{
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
        throw new Error('Could not initialize @turbowarp/packager exports.');
      }
      return resolved as TurboWarpModule;
    });
  }
  return packagerModulePromise;
}

interface CacheEntry {
  data: Buffer;
  filename: string;
  title: string;
  projectId: string;
  createdAt: number;
}

const htmlCache = new Map<string, CacheEntry>();
let cacheTotalBytes = 0;

function evictCacheIfNeeded(): void {
  const now = Date.now();
  for (const [key, entry] of htmlCache.entries()) {
    if (now - entry.createdAt > CACHE_TTL_MS) {
      cacheTotalBytes -= entry.data.byteLength;
      htmlCache.delete(key);
    }
  }
  while (htmlCache.size > CACHE_MAX_ENTRIES || cacheTotalBytes > CACHE_MAX_TOTAL_BYTES) {
    const oldestKey = htmlCache.keys().next().value;
    if (!oldestKey) break;
    const removed = htmlCache.get(oldestKey);
    if (removed) cacheTotalBytes -= removed.data.byteLength;
    htmlCache.delete(oldestKey);
  }
}

function getCachedHtml(key: string): CacheEntry | null {
  const entry = htmlCache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.createdAt > CACHE_TTL_MS) {
    cacheTotalBytes -= entry.data.byteLength;
    htmlCache.delete(key);
    return null;
  }
  // Refresh LRU ordering
  htmlCache.delete(key);
  htmlCache.set(key, entry);
  return entry;
}

function setCachedHtml(key: string, entry: CacheEntry): void {
  if (entry.data.byteLength > CACHE_MAX_TOTAL_BYTES / 2) return;
  const existing = htmlCache.get(key);
  if (existing) cacheTotalBytes -= existing.data.byteLength;
  htmlCache.set(key, entry);
  cacheTotalBytes += entry.data.byteLength;
  evictCacheIfNeeded();
}

let activeJobs = 0;
async function withJobSlot<T>(fn: () => Promise<T>): Promise<T> {
  if (activeJobs >= MAX_CONCURRENT_JOBS) {
    const err = new Error('Packager is busy handling other builds. Please retry in a few seconds.');
    (err as any).statusCode = 429;
    throw err;
  }
  activeJobs += 1;
  try {
    return await fn();
  } finally {
    activeJobs -= 1;
  }
}

async function fetchProjectMetadata(projectId: string): Promise<{
  meta: ProjectMeta;
  projectToken: string | null;
}> {
  const safeId = encodeURIComponent(projectId);
  const res = await fetch(`https://trampoline.turbowarp.org/api/projects/${safeId}`, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(12000),
  });

  if (res.status === 404) {
    const err = new Error(`Scratch project ${projectId} was not found or is not shared.`);
    (err as any).statusCode = 404;
    throw err;
  }
  if (!res.ok) {
    const err = new Error(`Failed to fetch project metadata (upstream HTTP ${res.status}).`);
    (err as any).statusCode = 502;
    throw err;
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
      title: typeof raw.title === 'string' && raw.title.trim() ? raw.title.trim() : `Project ${projectId}`,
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

async function fetchScratchProjectBytes(projectId: string, token: string | null): Promise<Buffer> {
  const safeId = encodeURIComponent(projectId);
  const url = token
    ? `https://projects.scratch.mit.edu/${safeId}?token=${encodeURIComponent(token)}`
    : `https://projects.scratch.mit.edu/${safeId}`;

  const res = await fetch(url, {
    signal: AbortSignal.timeout(20000),
  });

  if (res.status === 404 || res.status === 403) {
    const err = new Error(`Project ${projectId} data could not be accessed (HTTP ${res.status}).`);
    (err as any).statusCode = 404;
    throw err;
  }
  if (!res.ok) {
    const err = new Error(`Failed to download Scratch project data (upstream HTTP ${res.status}).`);
    (err as any).statusCode = 502;
    throw err;
  }

  const contentLength = Number(res.headers.get('content-length') || 0);
  if (contentLength > MAX_FETCH_BYTES) {
    const err = new Error('Project payload exceeds the 50 MB server limit.');
    (err as any).statusCode = 413;
    throw err;
  }

  const arrayBuffer = await res.arrayBuffer();
  if (arrayBuffer.byteLength > MAX_FETCH_BYTES) {
    const err = new Error('Project payload exceeds the 50 MB server limit.');
    (err as any).statusCode = 413;
    throw err;
  }

  return Buffer.from(arrayBuffer);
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

  packager.options.app.windowTitle = options.title.trim() || resolvedTitle || `Project ${projectId || 'Smart Pack'}`;
}

async function compileBufferToHtml(
  projectBytes: Buffer,
  options: PackOptions,
  projectId: string,
  fallbackTitle: string
): Promise<{ data: Buffer; filename: string; title: string }> {
  const tw = await getTurboWarpPackager();
  const loaded = await tw.loadProject(projectBytes);
  const packager = new tw.Packager();
  packager.project = loaded;

  const resolvedTitle = options.title.trim() || fallbackTitle || loaded.title || `Project ${projectId || 'Smart Pack'}`;
  applyOptionsToPackager(packager, options, projectId, resolvedTitle);

  const result = await packager.package();
  const filename = sanitizeFilename(resolvedTitle, projectId || 'upload');
  return {
    data: Buffer.from(result.data),
    filename,
    title: resolvedTitle,
  };
}

function sendPackagedHtml(
  res: Response,
  payload: { data: Buffer; filename: string; title: string; projectId: string },
  download: boolean,
  durationMs: number,
  cacheStatus: 'HIT' | 'MISS' | 'BYPASS'
): void {
  const disposition = download ? 'attachment' : 'inline';
  const safeAsciiName = payload.filename.replace(/["\\\r\n]/g, '');

  res.status(200);
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Content-Disposition', `${disposition}; filename="${safeAsciiName}"`);
  res.setHeader('Content-Length', String(payload.data.byteLength));
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Smart-Pack-Engine', 'turbowarp-packager');
  res.setHeader('X-Smart-Pack-Project-Id', payload.projectId);
  res.setHeader('X-Smart-Pack-Title', encodeURIComponent(payload.title));
  res.setHeader('X-Smart-Pack-Duration-Ms', String(durationMs));
  res.setHeader('X-Smart-Pack-Cache', cacheStatus);
  res.setHeader('Cache-Control', cacheStatus === 'BYPASS' ? 'no-store' : 'public, max-age=300');
  res.end(payload.data);
}

async function handleProjectIdPackRequest(
  rawProject: string,
  options: PackOptions,
  res: Response
): Promise<void> {
  const parsed = parseProjectInput(rawProject);
  if (!parsed.ok) {
    res.status(400).json({ error: parsed.error });
    return;
  }

  const startedAt = Date.now();
  const { download, ...cacheableOptions } = options;
  const cacheKey = `${parsed.projectId}:${JSON.stringify(cacheableOptions)}`;

  const cached = getCachedHtml(cacheKey);
  if (cached) {
    sendPackagedHtml(res, cached, download, Date.now() - startedAt, 'HIT');
    return;
  }

  const result = await withJobSlot(async () => {
    const { meta, projectToken } = await fetchProjectMetadata(parsed.projectId);
    const bytes = await fetchScratchProjectBytes(parsed.projectId, projectToken);
    const compiled = await compileBufferToHtml(bytes, options, parsed.projectId, meta.title);
    return {
      ...compiled,
      projectId: parsed.projectId,
      createdAt: Date.now(),
    };
  });

  setCachedHtml(cacheKey, result);
  sendPackagedHtml(res, result, download, Date.now() - startedAt, 'MISS');
}

const jsonPackBodySchema = z.object({
  project: z.string().min(1).max(512),
  options: z.record(z.string(), z.unknown()).optional(),
});

function setPublicApiCors(res: Response): void {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept');
  res.setHeader(
    'Access-Control-Expose-Headers',
    'Content-Disposition, Content-Length, X-Smart-Pack-Engine, X-Smart-Pack-Project-Id, X-Smart-Pack-Title, X-Smart-Pack-Duration-Ms, X-Smart-Pack-Cache'
  );
}

async function startServer(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Public stateless API CORS
  app.use('/api', (req, res, next) => {
    setPublicApiCors(res);
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.get('/api/health', async (_req: Request, res: Response) => {
    let packagerVersion = 'unknown';
    try {
      const pkgPath = path.resolve(__dirname, 'node_modules/@turbowarp/packager/package.json');
      const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'));
      packagerVersion = String(pkg.version || 'unknown');
    } catch {
      // Keep unknown if unreadable
    }
    res.json({
      ok: true,
      engine: '@turbowarp/packager',
      version: packagerVersion,
      outputFormat: 'html',
      activeJobs,
      maxConcurrentJobs: MAX_CONCURRENT_JOBS,
      defaults: DEFAULT_PACK_OPTIONS,
    });
  });

  app.get('/api/project-meta/:project', async (req: Request, res: Response) => {
    const rawProject = String(req.params.project || '');
    const parsed = parseProjectInput(rawProject);
    if (!parsed.ok) {
      res.status(400).json({ error: parsed.error });
      return;
    }
    try {
      const { meta } = await fetchProjectMetadata(parsed.projectId);
      res.json(meta);
    } catch (err: any) {
      const status = typeof err?.statusCode === 'number' ? err.statusCode : 500;
      res.status(status).json({ error: err?.message || 'Could not load project metadata.' });
    }
  });

  // Path-style REST endpoint: GET /api/pack/104.html?turbo=true&fps=60
  app.get('/api/pack/:project', async (req: Request, res: Response) => {
    try {
      const rawProject = String(req.params.project || '');
      const options = parsePackOptionsFromQuery(req.query as Record<string, unknown>);
      await handleProjectIdPackRequest(rawProject, options, res);
    } catch (err: any) {
      const status = typeof err?.statusCode === 'number' ? err.statusCode : 500;
      res.status(status).json({ error: err?.message || 'Packaging failed.' });
    }
  });

  // Query-style REST endpoint: GET /api/pack?project=104&turbo=true&fps=60
  app.get('/api/pack', async (req: Request, res: Response) => {
    const rawProject = String(req.query.project ?? req.query.id ?? req.query.url ?? '');
    if (!rawProject.trim()) {
      res.status(400).json({
        error: 'Missing required "project" query parameter. Example: /api/pack?project=104',
        usage: {
          pathEndpoint: '/api/pack/:projectId.html',
          queryEndpoint: '/api/pack?project=:projectId',
          uploadEndpoint: 'POST /api/pack (JSON { project, options } or raw .sb3/.sb2/.sb bytes)',
        },
      });
      return;
    }
    try {
      const options = parsePackOptionsFromQuery(req.query as Record<string, unknown>);
      await handleProjectIdPackRequest(rawProject, options, res);
    } catch (err: any) {
      const status = typeof err?.statusCode === 'number' ? err.statusCode : 500;
      res.status(status).json({ error: err?.message || 'Packaging failed.' });
    }
  });

  // POST /api/pack: supports JSON { project, options } or raw .sb/.sb2/.sb3 binary body
  app.post(
    '/api/pack',
    express.json({ limit: '1mb' }),
    express.raw({
      type: ['application/octet-stream', 'application/x-scratch', 'application/zip'],
      limit: MAX_UPLOAD_BYTES,
    }),
    async (req: Request, res: Response) => {
      try {
        if (Buffer.isBuffer(req.body) && req.body.byteLength > 0) {
          const startedAt = Date.now();
          const options = parsePackOptionsFromQuery(req.query as Record<string, unknown>);
          const fallbackTitle = options.title.trim() || 'Uploaded Project';
          const compiled = await withJobSlot(() =>
            compileBufferToHtml(req.body as Buffer, options, 'upload', fallbackTitle)
          );
          sendPackagedHtml(
            res,
            { ...compiled, projectId: 'upload' },
            options.download,
            Date.now() - startedAt,
            'BYPASS'
          );
          return;
        }

        const parsedBody = jsonPackBodySchema.safeParse(req.body);
        if (!parsedBody.success) {
          res.status(400).json({
            error:
              'Invalid POST body. Send JSON { "project": "104", "options": { ... } } or raw .sb3 binary bytes with Content-Type: application/octet-stream.',
          });
          return;
        }

        const mergedQuery: Record<string, unknown> = {
          ...(req.query as Record<string, unknown>),
          ...(parsedBody.data.options || {}),
        };
        const options = parsePackOptionsFromQuery(mergedQuery);
        await handleProjectIdPackRequest(parsedBody.data.project, options, res);
      } catch (err: any) {
        const status = typeof err?.statusCode === 'number' ? err.statusCode : 500;
        res.status(status).json({ error: err?.message || 'Packaging failed.' });
      }
    }
  );

  // Unknown API route fallback
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  if (IS_PROD) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Smart Pack server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Smart Pack server:', err);
  process.exit(1);
});
