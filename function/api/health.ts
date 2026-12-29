import { DEFAULT_PACK_OPTIONS } from '../../src/shared/smartPack.ts';
import type { PagesHandler, SmartPackEnv } from '../_types.ts';
import { createPreflightResponse, isCloudflareRuntime, jsonResponse } from '../lib/http.ts';
import { MAX_CONCURRENT_JOBS, getActiveJobsCount } from '../lib/packager.ts';

export const onRequestOptions: PagesHandler<SmartPackEnv> = () => createPreflightResponse();

export const onRequestGet: PagesHandler<SmartPackEnv> = ({ env }) => {
  const runtime = env?.PACKAGER_UPSTREAM_URL
    ? 'cloudflare-proxy'
    : isCloudflareRuntime()
      ? 'cloudflare'
      : 'node';

  return jsonResponse({
    ok: true,
    engine: '@turbowarp/packager',
    version: '3.14.0',
    runtime,
    cacheLayers: {
      edgeCache: isCloudflareRuntime(),
      kvCache: Boolean(env?.SMART_PACK_CACHE),
      memoryCache: true,
    },
    outputFormat: 'html',
    activeJobs: getActiveJobsCount(),
    maxConcurrentJobs: MAX_CONCURRENT_JOBS,
    defaults: DEFAULT_PACK_OPTIONS,
  });
};
