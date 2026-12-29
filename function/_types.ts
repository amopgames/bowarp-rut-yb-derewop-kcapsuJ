export interface SmartPackEnv {
  /**
   * Optional upstream Node.js Smart Pack server URL (e.g. https://packager.example.com)
   * used when deploying to edge isolates where @turbowarp/packager's filesystem/CPU
   * requirements exceed Cloudflare Worker limits.
   */
  PACKAGER_UPSTREAM_URL?: string;
  /**
   * Optional environment label reported by /api/health.
   */
  SMART_PACK_ENV?: string;
  /**
   * Optional KV namespace binding for caching compiled HTML (recommended for Cloudflare Pages).
   */
  SMART_PACK_CACHE?: {
    get(key: string, type: 'arrayBuffer'): Promise<ArrayBuffer | null>;
    put(
      key: string,
      value: ArrayBuffer | Uint8Array | string,
      options?: { expirationTtl?: number; metadata?: Record<string, string> }
    ): Promise<void>;
  };
}

export interface ExecutionContextLike {
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException?(): void;
}

export interface PagesEventContext<
  Env = SmartPackEnv,
  Params extends Record<string, string | string[] | undefined> = Record<string, string>,
> {
  request: Request;
  env: Env;
  params: Params;
  waitUntil(promise: Promise<unknown>): void;
  next(input?: Request | string, init?: RequestInit): Promise<Response>;
  data: Record<string, unknown>;
}

export type PagesHandler<
  Env = SmartPackEnv,
  Params extends Record<string, string | string[] | undefined> = Record<string, string>,
> = (context: PagesEventContext<Env, Params>) => Response | Promise<Response>;
