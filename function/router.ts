import type { PagesEventContext, SmartPackEnv } from './_types.ts';
import { createPreflightResponse, errorResponse, withCors } from './lib/http.ts';
import { onRequestGet as healthGet } from './api/health.ts';
import { onRequestGet as metaGet } from './api/project-meta/[project].ts';
import { onRequestGet as packByIdGet } from './api/pack/[project].ts';
import { onRequestGet as packIndexGet, onRequestPost as packIndexPost } from './api/pack/index.ts';

function makeContext<Params extends Record<string, string | string[] | undefined>>(
  request: Request,
  env: SmartPackEnv,
  params: Params,
  waitUntil: (promise: Promise<unknown>) => void
): PagesEventContext<SmartPackEnv, Params> {
  return {
    request,
    env,
    params,
    waitUntil,
    data: {},
    next: () => Promise.resolve(errorResponse('Not found.', 404)),
  };
}

/**
 * Unified Web-Standard router for every Smart Pack /api/* endpoint.
 * Used identically by:
 *   1. Cloudflare Pages Functions (/functions/api/[[path]].ts)
 *   2. Local Express dev/runtime adapter (/server.ts)
 */
export async function handleApiRequest(
  request: Request,
  env: SmartPackEnv = {},
  waitUntil: (promise: Promise<unknown>) => void = () => {}
): Promise<Response> {
  if (request.method === 'OPTIONS') {
    return createPreflightResponse();
  }

  const url = new URL(request.url);
  const pathname = url.pathname.replace(/\/+$/, '') || '/';
  const method = request.method.toUpperCase();

  try {
    // GET /api/health
    if (pathname === '/api/health') {
      if (method !== 'GET') return errorResponse('Method not allowed.', 405);
      return withCors(await healthGet(makeContext(request, env, {}, waitUntil)));
    }

    // GET /api/project-meta/:project
    if (pathname.startsWith('/api/project-meta/')) {
      if (method !== 'GET') return errorResponse('Method not allowed.', 405);
      const rawProject = decodeURIComponent(pathname.slice('/api/project-meta/'.length));
      if (!rawProject || rawProject.includes('/')) {
        return errorResponse('Invalid project metadata path.', 400);
      }
      return withCors(await metaGet(makeContext(request, env, { project: rawProject }, waitUntil)));
    }

    // GET / POST /api/pack
    if (pathname === '/api/pack') {
      if (method === 'GET') {
        return withCors(await packIndexGet(makeContext(request, env, {}, waitUntil)));
      }
      if (method === 'POST') {
        return withCors(await packIndexPost(makeContext(request, env, {}, waitUntil)));
      }
      return errorResponse('Method not allowed.', 405);
    }

    // GET /api/pack/:project (supports both /api/pack/104 and /api/pack/104.html)
    if (pathname.startsWith('/api/pack/')) {
      if (method !== 'GET') return errorResponse('Method not allowed.', 405);
      const rawProject = decodeURIComponent(pathname.slice('/api/pack/'.length));
      if (!rawProject || rawProject.includes('/')) {
        return errorResponse('Invalid pack project path.', 400);
      }
      return withCors(
        await packByIdGet(makeContext(request, env, { project: rawProject }, waitUntil))
      );
    }

    return errorResponse('API endpoint not found.', 404);
  } catch (err: any) {
    return errorResponse(err?.message || 'Internal server error.', 500);
  }
}
