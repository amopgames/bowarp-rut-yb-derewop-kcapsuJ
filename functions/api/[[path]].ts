import { handleApiRequest } from '../../function/router.ts';
import type { PagesHandler, SmartPackEnv } from '../../function/_types.ts';

/**
 * Cloudflare Pages requires the root directory name `/functions` for automatic
 * file-based routing. This thin bridge delegates all `/api/*` traffic directly
 * to the single-source-of-truth implementation in `/function/`.
 */
export const onRequest: PagesHandler<SmartPackEnv> = ({ request, env, waitUntil }) => {
  return handleApiRequest(request, env, waitUntil);
};
