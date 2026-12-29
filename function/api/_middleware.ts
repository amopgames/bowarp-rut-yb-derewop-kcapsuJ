import type { PagesHandler, SmartPackEnv } from '../_types.ts';
import { createPreflightResponse, errorResponse, withCors } from '../lib/http.ts';
import { SmartPackError } from '../lib/packager.ts';

export const onRequest: PagesHandler<SmartPackEnv> = async (context) => {
  if (context.request.method === 'OPTIONS') {
    return createPreflightResponse();
  }

  try {
    const response = await context.next();
    return withCors(response);
  } catch (err: any) {
    const status = err instanceof SmartPackError ? err.statusCode : 500;
    const message = err?.message || 'Unexpected API error.';
    return errorResponse(message, status);
  }
};
