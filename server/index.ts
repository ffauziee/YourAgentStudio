import fs from 'node:fs';
import http, { type IncomingMessage, type ServerResponse } from 'node:http';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { WebSocket, WebSocketServer } from 'ws';
import {
  HOOK_PROVIDERS,
  parseAgentEvent,
  type AgentEvent,
  type HookProvider,
  type WsMessage,
} from '../shared/protocol.ts';
import { createCodexUsageReader } from './codexUsage.ts';
import { createGeminiUsageReader } from './geminiUsage.ts';
import { HookManager, type HookManagerOptions } from './hookManager.ts';
import { SessionStore, type SessionStoreOptions } from './sessionStore.ts';
import { LayoutStore } from './layoutStore.ts';

const HOST = '127.0.0.1';
const DEFAULT_PORT = 43110;
const APP_VERSION = '1.0.0';
const MAX_BODY_BYTES = 256 * 1024;
const STALE_SWEEP_INTERVAL_MS = 60 * 1000;

export interface StudioServerOptions {
  host?: string;
  port?: number;
  staticDir?: string;
  layoutDir?: string;
  storeOptions?: SessionStoreOptions;
  hookManagerOptions?: Omit<HookManagerOptions, 'getProviderLastEventAt' | 'port'>;
  autoManageHooks?: boolean;
  idleShutdownMs?: number;
  onIdleShutdown?: () => void;
}

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.map': 'application/json; charset=utf-8',
};

function defaultStaticDir(): string {
  const currentFile = fileURLToPath(import.meta.url);
  return path.resolve(path.dirname(currentFile), '..', 'dist', 'client');
}

function tryServeStatic(
  reqMethod: string,
  pathname: string,
  staticDir: string,
  res: ServerResponse,
): boolean {
  if (reqMethod !== 'GET' && reqMethod !== 'HEAD') {
    return false;
  }
  if (pathname.startsWith('/api/') || pathname === '/api' || pathname === '/ws') {
    return false;
  }

  let decodedPath: string;
  try {
    decodedPath = decodeURIComponent(pathname);
  } catch {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Bad Request');
    return true;
  }

  const rootResolved = path.resolve(staticDir);
  const rootPrefix = rootResolved.endsWith(path.sep)
    ? rootResolved
    : `${rootResolved}${path.sep}`;

  const relPath = decodedPath === '/' ? 'index.html' : decodedPath.replace(/^\/+/, '');
  let targetFile = path.resolve(rootResolved, relPath);

  // Prevent path traversal outside dist/client
  if (targetFile !== rootResolved && !targetFile.startsWith(rootPrefix)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return true;
  }

  const hasExtension = path.extname(targetFile).length > 0;
  let stat: fs.Stats | null = null;
  try {
    stat = fs.statSync(targetFile);
  } catch {
    stat = null;
  }

  if (!stat || !stat.isFile()) {
    if (hasExtension) {
      return false;
    }
    // SPA fallback to index.html
    targetFile = path.join(rootResolved, 'index.html');
    try {
      stat = fs.statSync(targetFile);
    } catch {
      stat = null;
    }
    if (!stat || !stat.isFile()) {
      const hint =
        'Agent Studio client build not found in dist/client. Run "npm run build" or use "npm run dev".';
      res.writeHead(503, {
        'Content-Type': 'text/plain; charset=utf-8',
        'Content-Length': Buffer.byteLength(hint),
        'Cache-Control': 'no-store',
      });
      res.end(reqMethod === 'HEAD' ? undefined : hint);
      return true;
    }
  }

  const ext = path.extname(targetFile).toLowerCase();
  const contentType = MIME_TYPES[ext] ?? 'application/octet-stream';
  const cacheControl =
    ext === '.html'
      ? 'no-cache'
      : decodedPath.startsWith('/assets/')
        ? 'public, max-age=31536000, immutable'
        : 'public, max-age=3600';

  const content = fs.readFileSync(targetFile);
  res.writeHead(200, {
    'Content-Type': contentType,
    'Content-Length': content.byteLength,
    'Cache-Control': cacheControl,
  });
  res.end(reqMethod === 'HEAD' ? undefined : content);
  return true;
}

export interface StudioServerInstance {
  server: http.Server;
  wss: WebSocketServer;
  store: SessionStore;
  hookManager: HookManager;
  start: () => Promise<{ host: string; port: number }>;
  close: () => Promise<void>;
}

function sendJson(
  res: ServerResponse,
  statusCode: number,
  body: unknown,
): void {
  const payload = JSON.stringify(body);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(payload),
    'Cache-Control': 'no-store',
  });
  res.end(payload);
}

function readJsonBody(req: IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let totalBytes = 0;

    req.on('data', (chunk: Buffer | string) => {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      totalBytes += buf.length;
      if (totalBytes > MAX_BODY_BYTES) {
        req.destroy();
        reject(new Error('Payload too large'));
        return;
      }
      chunks.push(buf);
    });

    req.on('end', () => {
      const text = Buffer.concat(chunks).toString('utf8').trim();
      if (text.length === 0) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(text));
      } catch {
        reject(new Error('Invalid JSON body'));
      }
    });

    req.on('error', reject);
  });
}

function parseProviderList(raw: unknown): HookProvider[] | null {
  if (raw === undefined) {
    return [...HOOK_PROVIDERS];
  }
  if (!Array.isArray(raw) || raw.length === 0) {
    return null;
  }
  const valid: HookProvider[] = [];
  for (const item of raw) {
    if (item === 'codex' || item === 'antigravity') {
      if (!valid.includes(item)) {
        valid.push(item);
      }
    } else {
      return null;
    }
  }
  return valid;
}

export function createStudioServer(
  options: StudioServerOptions = {},
): StudioServerInstance {
  const host = options.host ?? HOST;
  const port = options.port ?? DEFAULT_PORT;
  const staticDir = options.staticDir ?? defaultStaticDir();
  const idleShutdownMs =
    typeof options.idleShutdownMs === 'number' && options.idleShutdownMs > 0
      ? options.idleShutdownMs
      : 0;
  const autoManageHooks = options.autoManageHooks === true;

  const store = new SessionStore(options.storeOptions);
  const layouts = new LayoutStore(options.layoutDir);
  const getCodexUsage = createCodexUsageReader();
  const getGeminiUsage = createGeminiUsageReader();
  const hookManager = new HookManager({
    ...options.hookManagerOptions,
    port,
    getProviderLastEventAt: (provider) => store.getProviderLastEventAt(provider),
  });

  const wss = new WebSocketServer({ noServer: true });
  const activeTimers = new Set<ReturnType<typeof setTimeout>>();
  let idleTimer: ReturnType<typeof setTimeout> | null = null;
  let started = false;
  let hooksSuspended = false;
  let closing = false;

  const clearIdleTimer = () => {
    if (idleTimer !== null) {
      clearTimeout(idleTimer);
      idleTimer = null;
    }
  };

  const scheduleIdleShutdown = () => {
    if (idleShutdownMs <= 0 || closing || wss.clients.size > 0) {
      return;
    }
    clearIdleTimer();
    idleTimer = setTimeout(() => {
      idleTimer = null;
      if (closing || wss.clients.size > 0) {
        return;
      }
      void close().finally(() => {
        options.onIdleShutdown?.();
      });
    }, idleShutdownMs);
  };

  const broadcast = (message: WsMessage): void => {
    const serialized = JSON.stringify(message);
    for (const client of wss.clients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(serialized);
      }
    }
  };

  const ingestEvent = (event: AgentEvent): void => {
    const result = store.applyEvent(event);
    if (!result.changed) {
      return;
    }
    if (result.upserted) {
      broadcast({
        type: 'upsert',
        session: result.upserted,
        providerLastEventAt: store.getAllProviderLastEventAt(),
        providerUsage: store.getProviderUsage(),
      });
    }
    for (const key of result.removedKeys) {
      broadcast({ type: 'remove', key });
    }
  };

  const scheduleTestSequence = (provider: HookProvider): void => {
    const sessionId = `test-${provider}`;
    const projectId = process.cwd();
    const projectLabel = path.basename(projectId) || 'agent-studio';
    const modelName =
      provider === 'codex' ? 'gpt-5-codex' : 'gemini-pro';

    const steps: Array<{
      delayMs: number;
      state: AgentEvent['state'];
      activity: AgentEvent['activity'];
      toolName?: string;
      summary: string;
    }> = [
      {
        delayMs: 0,
        state: 'planning',
        activity: 'plan',
        toolName: 'update_plan',
        summary: `Test event (${provider}): planning`,
      },
      {
        delayMs: 1800,
        state: 'coding',
        activity: 'edit',
        toolName: 'edit_file',
        summary: `Test event (${provider}): editing studio.ts`,
      },
      {
        delayMs: 3600,
        state: 'running',
        activity: 'test',
        toolName: 'run_command',
        summary: `Test event (${provider}): running vitest`,
      },
      {
        delayMs: 5400,
        state: 'success',
        activity: 'test',
        toolName: 'run_command',
        summary: `Test event (${provider}): tests passed`,
      },
      {
        delayMs: 8500,
        state: 'idle',
        activity: 'idle',
        summary: `Test event (${provider}): ready`,
      },
    ];

    for (const step of steps) {
      const fire = () => {
        ingestEvent({
          version: 1,
          provider,
          sessionId,
          agentId: 'main',
          projectId,
          projectLabel,
          modelName,
          kind: 'upsert',
          state: step.state,
          activity: step.activity,
          ...(step.toolName ? { toolName: step.toolName } : {}),
          summary: step.summary,
          occurredAt: Date.now(),
        });
      };

      if (step.delayMs === 0) {
        fire();
      } else {
        const timer = setTimeout(() => {
          activeTimers.delete(timer);
          fire();
        }, step.delayMs);
        timer.unref();
        activeTimers.add(timer);
      }
    }
  };

  const server = http.createServer((req, res) => {
    void handleRequest(req, res);
  });

  const handleRequest = async (
    req: IncomingMessage,
    res: ServerResponse,
  ): Promise<void> => {
    const method = req.method ?? 'GET';
    const url = new URL(req.url ?? '/', `http://${host}:${port}`);
    const pathname = url.pathname;

    if (method === 'GET' && pathname === '/api/health') {
      sendJson(res, 200, {
        ok: true,
        app: 'agent-studio',
        version: APP_VERSION,
      });
      return;
    }

    if (method === 'GET' && pathname === '/api/state') {
      sendJson(res, 200, store.getSnapshot());
      return;
    }

    if (pathname === '/api/layout' && method === 'GET') {
      sendJson(res, 200, layouts.getSnapshot());
      return;
    }

    if (pathname === '/api/layout' && method === 'PUT') {
      let input: unknown;
      try {
        input = await readJsonBody(req);
      } catch {
        sendJson(res, 400, { error: 'Invalid layout request.' });
        return;
      }
      let result;
      try {
        result = layouts.save(input);
      } catch {
        sendJson(res, 500, { error: 'Could not write the layout. Check disk space and folder permissions.' });
        return;
      }
      if (!result.ok) {
        sendJson(res, result.current ? 409 : 400, result);
        return;
      }
      sendJson(res, 200, result.snapshot);
      broadcast({ type: 'layout', layout: result.snapshot });
      return;
    }

    if (method === 'GET' && pathname === '/api/usage/codex') {
      sendJson(res, 200, { usage: await getCodexUsage() });
      return;
    }

    if (method === 'GET' && pathname === '/api/usage/gemini') {
      sendJson(res, 200, { usage: await getGeminiUsage() });
      return;
    }

    if (method === 'GET' && pathname === '/api/usage') {
      sendJson(res, 200, {
        ok: true,
        serverTime: Date.now(),
        usage: store.getProviderUsage(),
      });
      return;
    }

    if (method === 'POST' && pathname === '/api/usage/reset') {
      try {
        const body = (await readJsonBody(req)) as Record<string, unknown>;
        const provider = body?.provider;
        if (
          provider !== undefined &&
          provider !== 'codex' &&
          provider !== 'antigravity'
        ) {
          sendJson(res, 400, {
            ok: false,
            error: 'provider must be codex or antigravity',
          });
          return;
        }
        store.resetProviderUsage(provider);
        sendJson(res, 200, {
          ok: true,
          usage: store.getProviderUsage(),
        });
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Failed to reset usage';
        sendJson(res, 400, { ok: false, error: message });
      }
      return;
    }

    if (method === 'POST' && pathname === '/api/events') {
      try {
        const body = await readJsonBody(req);
        const event = parseAgentEvent(body);
        if (!event) {
          sendJson(res, 400, { ok: false, error: 'Invalid AgentEvent payload' });
          return;
        }
        ingestEvent(event);
        sendJson(res, 200, { ok: true });
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Failed to parse request body';
        sendJson(res, 400, { ok: false, error: message });
      }
      return;
    }

    const dismissMatch = /^\/api\/sessions\/([^/]+)\/dismiss$/.exec(pathname);
    if (method === 'POST' && dismissMatch && dismissMatch[1]) {
      const key = decodeURIComponent(dismissMatch[1]);
      const removed = store.dismiss(key);
      for (const removedKey of removed) {
        broadcast({ type: 'remove', key: removedKey });
      }
      sendJson(res, 200, { ok: true, removed });
      return;
    }

    if (method === 'GET' && pathname === '/api/hooks/status') {
      sendJson(res, 200, {
        ok: true,
        statuses: hookManager.getStatus(),
      });
      return;
    }

    if (method === 'POST' && pathname === '/api/hooks/install') {
      try {
        const body = (await readJsonBody(req)) as Record<string, unknown>;
        const providers = parseProviderList(body?.providers);
        if (!providers) {
          sendJson(res, 400, {
            ok: false,
            error: 'providers must be a non-empty array of codex/antigravity',
          });
          return;
        }
        const result = hookManager.install(providers);
        sendJson(res, result.ok ? 200 : 400, result);
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Failed to install hooks';
        sendJson(res, 400, { ok: false, error: message });
      }
      return;
    }

    if (method === 'POST' && pathname === '/api/hooks/uninstall') {
      try {
        const body = (await readJsonBody(req)) as Record<string, unknown>;
        const providers = parseProviderList(body?.providers);
        if (!providers) {
          sendJson(res, 400, {
            ok: false,
            error: 'providers must be a non-empty array of codex/antigravity',
          });
          return;
        }
        const result = hookManager.uninstall(providers);
        sendJson(res, result.ok ? 200 : 400, result);
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Failed to uninstall hooks';
        sendJson(res, 400, { ok: false, error: message });
      }
      return;
    }

    if (method === 'POST' && pathname === '/api/hooks/test') {
      try {
        const body = (await readJsonBody(req)) as Record<string, unknown>;
        const provider = body?.provider ?? 'antigravity';
        if (provider !== 'codex' && provider !== 'antigravity') {
          sendJson(res, 400, {
            ok: false,
            error: 'provider must be codex or antigravity',
          });
          return;
        }
        scheduleTestSequence(provider);
        sendJson(res, 200, {
          ok: true,
          provider,
          statuses: hookManager.getStatus(),
        });
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Failed to send test event';
        sendJson(res, 400, { ok: false, error: message });
      }
      return;
    }

    if (tryServeStatic(method, pathname, staticDir, res)) {
      return;
    }

    sendJson(res, 404, { ok: false, error: 'Not found' });
  };

  server.on('upgrade', (req, socket, head) => {
    const url = new URL(req.url ?? '/', `http://${host}:${port}`);
    if (url.pathname !== '/ws') {
      socket.destroy();
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit('connection', ws, req);
    });
  });

  wss.on('connection', (ws) => {
    clearIdleTimer();
    const message: WsMessage = {
      type: 'snapshot',
      snapshot: store.getSnapshot(),
      layout: layouts.getSnapshot(),
    };
    ws.send(JSON.stringify(message));
    ws.on('close', () => {
      if (wss.clients.size === 0) {
        scheduleIdleShutdown();
      }
    });
  });

  const staleInterval = setInterval(() => {
    const expired = store.expireStale();
    for (const key of expired) {
      broadcast({ type: 'remove', key });
    }
  }, STALE_SWEEP_INTERVAL_MS);
  staleInterval.unref();

  const start = (): Promise<{ host: string; port: number }> =>
    new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(port, host, () => {
        server.off('error', reject);
        started = true;
        if (autoManageHooks) {
          hooksSuspended = false;
          try {
            const restored = hookManager.resume();
            if (restored.length > 0) {
              console.log(`Restored Agent Studio hooks on startup: ${restored.join(', ')}`);
            }
          } catch (err) {
            console.error('Failed to restore Agent Studio hooks on startup:', err);
          }
        }
        const addr = server.address();
        const boundPort =
          typeof addr === 'object' && addr !== null ? addr.port : port;
        resolve({ host, port: boundPort });
      });
    });

  let closePromise: Promise<void> | null = null;

  const close = async (): Promise<void> => {
    if (closePromise) {
      return closePromise;
    }
    closing = true;
    clearIdleTimer();
    if (autoManageHooks && started && !hooksSuspended) {
      hooksSuspended = true;
      try {
        const suspended = hookManager.suspend();
        if (suspended.length > 0) {
          console.log(`Suspended Agent Studio hooks on shutdown: ${suspended.join(', ')}`);
        }
      } catch (err) {
        console.error('Failed to suspend Agent Studio hooks on shutdown:', err);
      }
    }
    closePromise = (async () => {
      clearInterval(staleInterval);
      for (const timer of activeTimers) {
        clearTimeout(timer);
      }
      activeTimers.clear();

      for (const client of wss.clients) {
        client.close();
      }
      await new Promise<void>((resolve) => {
        wss.close(() => resolve());
      });
      server.closeAllConnections?.();
      await new Promise<void>((resolve) => {
        server.close(() => resolve());
      });
    })();
    return closePromise;
  };

  return { server, wss, store, hookManager, start, close };
}

function isMainModule(): boolean {
  if (!process.argv[1]) {
    return false;
  }
  try {
    const currentFile = fileURLToPath(import.meta.url);
    const entryFile = path.resolve(process.argv[1]);
    return (
      pathToFileURL(currentFile).href.toLowerCase() ===
      pathToFileURL(entryFile).href.toLowerCase()
    );
  } catch {
    return false;
  }
}

if (isMainModule()) {
  const envPort = Number.parseInt(process.env.PORT ?? '', 10);
  const port = Number.isFinite(envPort) && envPort > 0 ? envPort : DEFAULT_PORT;
  const envIdleMs = Number.parseInt(process.env.AGENT_STUDIO_IDLE_EXIT_MS ?? '', 10);
  const idleShutdownMs =
    Number.isFinite(envIdleMs) && envIdleMs > 0 ? envIdleMs : 0;
  const envAutoHooks = process.env.AGENT_STUDIO_AUTO_MANAGE_HOOKS?.trim().toLowerCase();
  const autoManageHooks = envAutoHooks !== '0' && envAutoHooks !== 'false';

  const studioServer = createStudioServer({
    port,
    autoManageHooks,
    idleShutdownMs,
    onIdleShutdown: () => {
      console.log('All browser tabs closed. Agent Studio server shutting down.');
      process.exit(0);
    },
  });

  const handleSignal = () => {
    void studioServer.close().finally(() => {
      process.exit(0);
    });
  };
  process.once('SIGINT', handleSignal);
  process.once('SIGTERM', handleSignal);
  process.once('SIGBREAK', handleSignal);

  studioServer
    .start()
    .then(({ host, port: boundPort }) => {
      console.log(`Agent Studio server listening on http://${host}:${boundPort}`);
      if (idleShutdownMs > 0) {
        console.log(
          `Auto-shutdown enabled: exits ${Math.round(idleShutdownMs / 1000)}s after all browser tabs close.`,
        );
      }
    })
    .catch((err) => {
      console.error('Failed to start Agent Studio server:', err);
      process.exitCode = 1;
    });
}
