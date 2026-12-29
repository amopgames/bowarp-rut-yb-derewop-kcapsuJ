import test from 'node:test';
import assert from 'node:assert/strict';
import { handleApiRequest } from './router.ts';

test('handleApiRequest serves OPTIONS preflight with CORS headers', async () => {
  const res = await handleApiRequest(
    new Request('https://smartpack.pages.dev/api/pack/104.html', { method: 'OPTIONS' })
  );
  assert.equal(res.status, 204);
  assert.equal(res.headers.get('access-control-allow-origin'), '*');
  assert.match(res.headers.get('access-control-allow-methods') || '', /GET/);
  assert.match(res.headers.get('access-control-allow-methods') || '', /POST/);
});

test('handleApiRequest returns engine details on GET /api/health', async () => {
  const res = await handleApiRequest(
    new Request('https://smartpack.pages.dev/api/health', { method: 'GET' })
  );
  assert.equal(res.status, 200);
  const body = (await res.json()) as Record<string, any>;
  assert.equal(body.ok, true);
  assert.equal(body.engine, '@turbowarp/packager');
  assert.equal(body.outputFormat, 'html');
  assert.equal(body.cacheLayers.memoryCache, true);
});

test('handleApiRequest validates missing project param and disallowed URL hosts', async () => {
  const missing = await handleApiRequest(
    new Request('https://smartpack.pages.dev/api/pack', { method: 'GET' })
  );
  assert.equal(missing.status, 400);

  const disallowed = await handleApiRequest(
    new Request('https://smartpack.pages.dev/api/pack?project=http://127.0.0.1/bad', {
      method: 'GET',
    })
  );
  assert.equal(disallowed.status, 400);
  const body = (await disallowed.json()) as { error: string };
  assert.match(body.error, /scratch\.mit\.edu/);
});

test('handleApiRequest rejects unsupported methods and unknown API paths', async () => {
  const methodRes = await handleApiRequest(
    new Request('https://smartpack.pages.dev/api/health', { method: 'DELETE' })
  );
  assert.equal(methodRes.status, 405);

  const notFound = await handleApiRequest(
    new Request('https://smartpack.pages.dev/api/unknown', { method: 'GET' })
  );
  assert.equal(notFound.status, 404);
});

test('handleApiRequest compiles uploaded Scratch project JSON bytes to standalone HTML', async () => {
  const minimalProject = JSON.stringify({
    targets: [
      {
        isStage: true,
        name: 'Stage',
        variables: {},
        lists: {},
        broadcasts: {},
        blocks: {},
        comments: {},
        currentCostume: 0,
        costumes: [
          {
            name: 'backdrop1',
            dataFormat: 'svg',
            assetId: 'cd21514d0531fdffb22204e0ec5ed84a',
            md5ext: 'cd21514d0531fdffb22204e0ec5ed84a.svg',
            rotationCenterX: 240,
            rotationCenterY: 180,
          },
        ],
        sounds: [],
        volume: 100,
        layerOrder: 0,
      },
    ],
    monitors: [],
    extensions: [],
    meta: { semver: '3.0.0', vm: '0.2.0' },
  });

  const res = await handleApiRequest(
    new Request('https://smartpack.pages.dev/api/pack?title=EdgeTest', {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: minimalProject,
    })
  );

  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type') || '', /text\/html/);
  assert.match(res.headers.get('content-disposition') || '', /EdgeTest\.html/);
  assert.equal(res.headers.get('x-smart-pack-engine'), 'turbowarp-packager');

  const html = await res.text();
  assert.match(html, /^<!DOCTYPE html>/i);
});
