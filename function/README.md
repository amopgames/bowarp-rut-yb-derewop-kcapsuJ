# Smart Pack API (`/function/`)

All API logic is written with Web Standard APIs (`Request`, `Response`, `Headers`, `URL`, `Uint8Array`, `fetch`, `AbortSignal.timeout`) so the exact same handlers run on both **Cloudflare Pages Functions** and the local **Node.js/Express** dev server (`server.ts`).

## Structure

- `function/router.ts` — Unified Web-Standard router for `/api/*`.
- `function/api/_middleware.ts` — CORS, preflight (`OPTIONS`), and error middleware.
- `function/api/health.ts` — `GET /api/health`
- `function/api/project-meta/[project].ts` — `GET /api/project-meta/:project` (Edge cached)
- `function/api/pack/index.ts` — `GET /api/pack?project=...` and `POST /api/pack` (JSON or raw `.sb3`/`.sb2`/`.sb` upload)
- `function/api/pack/[project].ts` — `GET /api/pack/:project.html`
- `function/lib/packager.ts` — Packaging engine with 3 cache layers (Cloudflare Edge Cache API, optional KV binding `SMART_PACK_CACHE`, in-memory LRU cache) and optional `PACKAGER_UPSTREAM_URL` proxy offload.
- `function/lib/http.ts` — Shared CORS, JSON, error, and runtime detection helpers.
- `function/_types.ts` — Lightweight Cloudflare Pages types.

## Cloudflare Pages Note

Cloudflare Pages auto-routes files inside `/functions/` (plural) at the project root. The thin catch-all bridge at `functions/api/[[path]].ts` forwards all `/api/*` requests straight to `function/router.ts`, keeping `/function/` as the single source of truth.

## Deploying to Cloudflare Pages

1. Build command: `npm run build`
2. Build output directory: `dist`
3. Compatibility flags: `nodejs_compat` (configured in `wrangler.toml`)
4. **Optional upstream offload**: Because `@turbowarp/packager` compiles full Scratch projects into standalone HTML (often 1–10 MB), Cloudflare free-tier isolates may hit CPU/memory limits on large projects. Set `PACKAGER_UPSTREAM_URL` in Cloudflare Pages Environment Variables to proxy packaging requests to a Node.js Smart Pack instance while keeping caching, CORS, metadata lookup, and the frontend at the edge.
5. **Optional KV cache**: Bind a KV namespace as `SMART_PACK_CACHE` in `wrangler.toml` or the Cloudflare dashboard to persist compiled HTML across edge pops.
