export const PUBLIC_CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Accept',
  'Access-Control-Expose-Headers':
    'Content-Disposition, Content-Length, X-Smart-Pack-Engine, X-Smart-Pack-Project-Id, X-Smart-Pack-Title, X-Smart-Pack-Duration-Ms, X-Smart-Pack-Cache, X-Smart-Pack-Runtime',
};

export function createPreflightResponse(): Response {
  return new Response(null, {
    status: 204,
    headers: PUBLIC_CORS_HEADERS,
  });
}

export function withCors(response: Response): Response {
  const headers = new Headers(response.headers);
  for (const [key, value] of Object.entries(PUBLIC_CORS_HEADERS)) {
    headers.set(key, value);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export function jsonResponse(
  data: unknown,
  status = 200,
  extraHeaders: Record<string, string> = {}
): Response {
  const headers = new Headers({
    'Content-Type': 'application/json; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    ...PUBLIC_CORS_HEADERS,
    ...extraHeaders,
  });
  return new Response(JSON.stringify(data), { status, headers });
}

export function errorResponse(
  message: string,
  status: number,
  extra: Record<string, unknown> = {}
): Response {
  return jsonResponse({ error: message, ...extra }, status);
}

/**
 * Safely returns Cloudflare's default Edge Cache when running inside Cloudflare Workers/Pages,
 * or null in standard Node.js environments.
 */
export function getEdgeCache(): {
  match(request: Request | string): Promise<Response | undefined>;
  put(request: Request | string, response: Response): Promise<void>;
} | null {
  const maybeCaches = (globalThis as unknown as {
    caches?: {
      default?: {
        match(request: Request | string): Promise<Response | undefined>;
        put(request: Request | string, response: Response): Promise<void>;
      };
    };
  }).caches;
  if (maybeCaches && maybeCaches.default && typeof maybeCaches.default.match === 'function') {
    return maybeCaches.default;
  }
  return null;
}

export function isCloudflareRuntime(): boolean {
  return (
    typeof (globalThis as unknown as { WebSocketPair?: unknown }).WebSocketPair !== 'undefined' ||
    Boolean(getEdgeCache())
  );
}
