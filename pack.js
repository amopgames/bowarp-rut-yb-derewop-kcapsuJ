import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const DEFAULT_PROJECT_ID = '1374399929';
const PROJECT_ID_RE = /^[1-9]\d{0,14}$/;
const OUTPUT_PATH = path.resolve(process.cwd(), 'dist', 'game.html');

function resolveProjectId() {
  const raw = String(process.env.PROJECT_ID || process.argv[2] || DEFAULT_PROJECT_ID).trim();
  if (!PROJECT_ID_RE.test(raw)) {
    throw new Error(`Invalid Scratch project ID: "${raw}". Must be a positive integer.`);
  }
  return raw;
}

async function fetchMetadata(projectId) {
  const metaUrl = `https://trampoline.turbowarp.org/api/projects/${encodeURIComponent(projectId)}`;
  console.log(`Fetching metadata from ${metaUrl}...`);
  const res = await fetch(metaUrl, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(30000),
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch project metadata (HTTP ${res.status}).`);
  }
  const meta = await res.json();
  const title = typeof meta.title === 'string' && meta.title.trim() ? meta.title.trim() : `Project ${projectId}`;
  const token = typeof meta.project_token === 'string' ? meta.project_token : '';
  return { title, token };
}

async function fetchProjectBytes(projectId, token) {
  const safeId = encodeURIComponent(projectId);
  const projectUrl = token
    ? `https://projects.scratch.mit.edu/${safeId}?token=${encodeURIComponent(token)}`
    : `https://projects.scratch.mit.edu/${safeId}`;
  console.log(`Downloading project data for ${projectId}...`);
  const res = await fetch(projectUrl, {
    signal: AbortSignal.timeout(120000),
  });
  if (!res.ok) {
    throw new Error(`Failed to download project data (HTTP ${res.status}).`);
  }
  const arrayBuffer = await res.arrayBuffer();
  return Buffer.from(arrayBuffer);
}

async function loadTurboWarpPackager() {
  const require = createRequire(import.meta.url);
  if (process.env.PACKAGER_MODULE_PATH) {
    const mod = require(path.resolve(process.env.PACKAGER_MODULE_PATH));
    return mod?.Packager ? mod : mod?.default;
  }
  try {
    const mod = await import('@turbowarp/packager');
    return mod?.Packager ? mod : mod?.default;
  } catch {
    return require('@turbowarp/packager');
  }
}

async function main() {
  const startedAt = Date.now();
  const projectId = resolveProjectId();
  const { title, token } = await fetchMetadata(projectId);
  console.log(`Project: "${title}" (ID ${projectId})`);

  const projectBytes = await fetchProjectBytes(projectId, token);
  console.log(`Downloaded ${(projectBytes.byteLength / (1024 * 1024)).toFixed(2)} MB project payload.`);

  const PackagerMod = await loadTurboWarpPackager();
  if (!PackagerMod || !PackagerMod.loadProject || !PackagerMod.Packager) {
    throw new Error('Could not load @turbowarp/packager exports.');
  }

  console.log('Loading project into @turbowarp/packager...');
  const loadedProject = await PackagerMod.loadProject(projectBytes);

  const packager = new PackagerMod.Packager();
  packager.project = loadedProject;
  packager.options.target = 'html';
  packager.options.packagedRuntime = true;
  packager.options.projectId = projectId;
  packager.options.autoplay = true;
  packager.options.highQualityPen = true;
  packager.options.compiler.enabled = true;
  packager.options.compiler.warpTimer = true;
  packager.options.controls = {
    greenFlag: { enabled: true },
    stopAll: { enabled: true },
    fullscreen: { enabled: true },
    pause: { enabled: false },
  };
  packager.options.app.windowTitle = title;

  console.log('Compiling standalone HTML...');
  const result = await packager.package();

  fs.mkdirSync(path.dirname(OUTPUT_PATH), { recursive: true });
  fs.writeFileSync(OUTPUT_PATH, Buffer.from(result.data));

  const sizeMb = (result.data.byteLength / (1024 * 1024)).toFixed(2);
  const elapsedSec = ((Date.now() - startedAt) / 1000).toFixed(1);
  console.log(`Saved ${OUTPUT_PATH} (${sizeMb} MB) in ${elapsedSec}s.`);
}

main().catch((err) => {
  console.error('Packaging failed:', err);
  process.exit(1);
});
