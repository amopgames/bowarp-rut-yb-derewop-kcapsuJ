import express, { type Request as ExpressRequest, type Response as ExpressResponse } from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { handleApiRequest } from './function/router.ts';
import { MAX_UPLOAD_BYTES } from './function/lib/packager.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

async function readRequestBodyWithLimit(
  req: ExpressRequest,
  limitBytes: number
): Promise<Uint8Array | null> {
  const chunks: Uint8Array[] = [];
  let total = 0;

  for await (const chunk of req) {
    const buf = typeof chunk === 'string' ? Buffer.from(chunk) : (chunk as Uint8Array);
    total += buf.byteLength;
    if (total > limitBytes) {
      return null;
    }
    chunks.push(buf);
  }

  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return merged;
}

async function toWebRequest(req: ExpressRequest): Promise<Request | 'too_large'> {
  const protocol = (req.headers['x-forwarded-proto'] as string)?.split(',')[0]?.trim() || req.protocol || 'http';
  const host = (req.headers['x-forwarded-host'] as string)?.split(',')[0]?.trim() || req.headers.host || `localhost:${PORT}`;
  const url = `${protocol}://${host}${req.originalUrl || req.url}`;

  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (value === undefined) continue;
    if (Array.isArray(value)) {
      for (const item of value) headers.append(key, item);
    } else {
      headers.set(key, value);
    }
  }

  const method = (req.method || 'GET').toUpperCase();
  const hasBody = method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS';

  let body: BodyInit | undefined;
  if (hasBody) {
    const raw = await readRequestBodyWithLimit(req, MAX_UPLOAD_BYTES);
    if (raw === null) {
      return 'too_large';
    }
    if (raw.byteLength > 0) {
      body = raw as BodyInit;
    }
  }

  return new Request(url, { method, headers, body });
}

async function sendWebResponse(webRes: Response, res: ExpressResponse): Promise<void> {
  res.status(webRes.status);
  webRes.headers.forEach((value, key) => {
    // Express/Node manages transfer-encoding cleanly when writing raw buffers
    if (key.toLowerCase() === 'transfer-encoding') return;
    res.setHeader(key, value);
  });

  if (!webRes.body) {
    res.end();
    return;
  }

  const arrayBuffer = await webRes.arrayBuffer();
  res.end(Buffer.from(arrayBuffer));
}

async function startServer(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Delegate every /api/* route straight to the Cloudflare-optimized /function/ router
  app.use('/api', async (req: ExpressRequest, res: ExpressResponse) => {
    try {
      const webReq = await toWebRequest(req);
      if (webReq === 'too_large') {
        res.status(413).json({ error: 'Uploaded project file exceeds the 40 MB server limit.' });
        return;
      }

      const webRes = await handleApiRequest(webReq, {
        PACKAGER_UPSTREAM_URL: process.env.PACKAGER_UPSTREAM_URL,
        SMART_PACK_ENV: process.env.NODE_ENV || 'development',
      });

      await sendWebResponse(webRes, res);
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Internal server error.' });
    }
  });

  if (IS_PROD) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: ExpressRequest, res: ExpressResponse) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Smart Pack server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Smart Pack server:', err);
  process.exit(1);
});
