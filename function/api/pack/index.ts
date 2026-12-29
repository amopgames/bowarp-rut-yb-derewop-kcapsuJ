import { z } from 'zod';
import { parsePackOptionsFromQuery } from '../../../src/shared/smartPack.ts';
import type { PagesHandler, SmartPackEnv } from '../../_types.ts';
import { createPreflightResponse, errorResponse, withCors } from '../../lib/http.ts';
import {
  MAX_UPLOAD_BYTES,
  SmartPackError,
  packageProjectById,
  packageUploadedBytes,
} from '../../lib/packager.ts';

const jsonPackBodySchema = z.object({
  project: z.string().min(1).max(512),
  options: z.record(z.string(), z.unknown()).optional(),
});

const BINARY_CONTENT_TYPES = [
  'application/octet-stream',
  'application/x-scratch',
  'application/zip',
];

export const onRequestOptions: PagesHandler<SmartPackEnv> = () => createPreflightResponse();

export const onRequestGet: PagesHandler<SmartPackEnv> = async ({ request, env, waitUntil }) => {
  const url = new URL(request.url);
  const rawProject = (
    url.searchParams.get('project') ??
    url.searchParams.get('id') ??
    url.searchParams.get('url') ??
    ''
  ).trim();

  if (!rawProject) {
    return errorResponse(
      'Missing required "project" query parameter. Example: /api/pack?project=104',
      400,
      {
        usage: {
          pathEndpoint: '/api/pack/:projectId.html',
          queryEndpoint: '/api/pack?project=:projectId',
          uploadEndpoint: 'POST /api/pack (JSON { project, options } or raw .sb3/.sb2/.sb bytes)',
        },
      }
    );
  }

  try {
    const query = Object.fromEntries(url.searchParams.entries());
    const options = parsePackOptionsFromQuery(query);
    const response = await packageProjectById(rawProject, options, env, waitUntil, request.url);
    return withCors(response);
  } catch (err: any) {
    const status = err instanceof SmartPackError ? err.statusCode : 500;
    return errorResponse(err?.message || 'Packaging failed.', status);
  }
};

export const onRequestPost: PagesHandler<SmartPackEnv> = async ({ request, env, waitUntil }) => {
  const url = new URL(request.url);
  const query = Object.fromEntries(url.searchParams.entries());
  const contentType = (request.headers.get('content-type') || '').toLowerCase();

  try {
    if (BINARY_CONTENT_TYPES.some((t) => contentType.startsWith(t))) {
      const contentLength = Number(request.headers.get('content-length') || 0);
      if (contentLength > MAX_UPLOAD_BYTES) {
        return errorResponse('Uploaded project file exceeds the 40 MB server limit.', 413);
      }
      const bytes = new Uint8Array(await request.arrayBuffer());
      const options = parsePackOptionsFromQuery(query);
      const response = await packageUploadedBytes(bytes, options, env);
      return withCors(response);
    }

    let rawJson: unknown;
    try {
      rawJson = await request.json();
    } catch {
      return errorResponse(
        'Invalid POST body. Send JSON { "project": "104", "options": { ... } } or raw .sb3 binary bytes with Content-Type: application/octet-stream.',
        400
      );
    }

    const parsedBody = jsonPackBodySchema.safeParse(rawJson);
    if (!parsedBody.success) {
      return errorResponse(
        'Invalid POST body. Send JSON { "project": "104", "options": { ... } } or raw .sb3 binary bytes with Content-Type: application/octet-stream.',
        400
      );
    }

    const mergedQuery: Record<string, unknown> = {
      ...query,
      ...(parsedBody.data.options || {}),
    };
    const options = parsePackOptionsFromQuery(mergedQuery);
    const response = await packageProjectById(
      parsedBody.data.project,
      options,
      env,
      waitUntil,
      request.url
    );
    return withCors(response);
  } catch (err: any) {
    const status = err instanceof SmartPackError ? err.statusCode : 500;
    return errorResponse(err?.message || 'Packaging failed.', status);
  }
};
