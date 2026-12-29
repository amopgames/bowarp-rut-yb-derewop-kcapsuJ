import { parsePackOptionsFromQuery } from '../../../src/shared/smartPack.ts';
import type { PagesHandler, SmartPackEnv } from '../../_types.ts';
import { createPreflightResponse, errorResponse, withCors } from '../../lib/http.ts';
import { SmartPackError, packageProjectById } from '../../lib/packager.ts';

export const onRequestOptions: PagesHandler<SmartPackEnv> = () => createPreflightResponse();

export const onRequestGet: PagesHandler<SmartPackEnv, { project?: string }> = async ({
  request,
  params,
  env,
  waitUntil,
}) => {
  try {
    const rawProject = String(params.project || '');
    const url = new URL(request.url);
    const query = Object.fromEntries(url.searchParams.entries());
    const options = parsePackOptionsFromQuery(query);
    const response = await packageProjectById(rawProject, options, env, waitUntil, request.url);
    return withCors(response);
  } catch (err: any) {
    const status = err instanceof SmartPackError ? err.statusCode : 500;
    return errorResponse(err?.message || 'Packaging failed.', status);
  }
};
