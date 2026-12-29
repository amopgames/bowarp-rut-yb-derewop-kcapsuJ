import { parseProjectInput } from '../../../src/shared/smartPack.ts';
import type { PagesHandler, SmartPackEnv } from '../../_types.ts';
import {
  createPreflightResponse,
  errorResponse,
  getEdgeCache,
  jsonResponse,
} from '../../lib/http.ts';
import { SmartPackError, fetchProjectMetadata } from '../../lib/packager.ts';

export const onRequestOptions: PagesHandler<SmartPackEnv> = () => createPreflightResponse();

export const onRequestGet: PagesHandler<SmartPackEnv, { project?: string }> = async ({
  request,
  params,
  waitUntil,
}) => {
  const rawProject = String(params.project || '');
  const parsed = parseProjectInput(rawProject);
  if (!parsed.ok) {
    return errorResponse(parsed.error, 400);
  }

  const edgeCache = getEdgeCache();
  const cacheUrl = `${new URL(request.url).origin}/__smart_pack_meta/${encodeURIComponent(parsed.projectId)}`;

  if (edgeCache) {
    const cached = await edgeCache.match(cacheUrl);
    if (cached) {
      return cached;
    }
  }

  try {
    const { meta } = await fetchProjectMetadata(parsed.projectId);
    const response = jsonResponse(meta, 200, {
      'Cache-Control': 'public, max-age=60, s-maxage=300',
    });

    if (edgeCache) {
      const p = edgeCache.put(cacheUrl, response.clone());
      if (waitUntil) waitUntil(p);
      else void p;
    }

    return response;
  } catch (err: any) {
    const status = err instanceof SmartPackError ? err.statusCode : 500;
    return errorResponse(err?.message || 'Could not load project metadata.', status);
  }
};
