import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { createInterface } from 'node:readline';
import type { CodexUsageLimits, CodexUsageWindow } from '../shared/protocol.ts';

const USAGE_CACHE_MS = 30_000;
const REQUEST_TIMEOUT_MS = 10_000;

function asRecord(value: unknown): Record<string, unknown> | undefined {
  if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
}

function positiveNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
}

function readWindow(value: unknown): CodexUsageWindow | null {
  const window = asRecord(value);
  const used = window?.usedPercent;
  if (typeof used !== 'number' || !Number.isFinite(used)) return null;

  const resetSeconds = positiveNumber(window?.resetsAt);
  return {
    usedPercent: Math.max(0, Math.min(100, used)),
    durationMinutes: positiveNumber(window?.windowDurationMins),
    resetsAt: resetSeconds === null ? null : resetSeconds * 1000,
  };
}

export function parseCodexUsage(result: unknown): CodexUsageLimits | null {
  const response = asRecord(result);
  const byLimitId = asRecord(response?.rateLimitsByLimitId);
  const legacyLimits = asRecord(response?.rateLimits);
  const legacyIsCodex = legacyLimits?.limitId === 'codex'
    || (!byLimitId && legacyLimits?.limitId == null);
  const limits = asRecord(byLimitId?.codex) ?? (legacyIsCodex ? legacyLimits : undefined);
  const primary = readWindow(limits?.primary);
  const secondary = readWindow(limits?.secondary);
  return primary || secondary ? { primary, secondary } : null;
}

function codexExecutable(): string {
  if (process.platform === 'win32') {
    const appData = process.env.LOCALAPPDATA || path.join(homedir(), 'AppData', 'Local');
    const cli = path.join(appData, 'Programs', 'OpenAI', 'Codex', 'bin', 'codex.exe');
    if (existsSync(cli)) return cli;
  }
  return 'codex';
}

function readAppServerUsage(): Promise<CodexUsageLimits | null> {
  return new Promise((resolve) => {
    const child = spawn(codexExecutable(), ['app-server', '--listen', 'stdio://'], {
      cwd: homedir(),
      stdio: ['pipe', 'pipe', 'ignore'],
      windowsHide: true,
    });
    const lines = createInterface({ input: child.stdout });
    let settled = false;
    const finish = (limits: CodexUsageLimits | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      lines.close();
      child.stdin.end();
      child.kill();
      resolve(limits);
    };
    const timer = setTimeout(() => finish(null), REQUEST_TIMEOUT_MS);
    child.once('error', () => finish(null));
    child.once('close', () => finish(null));
    child.stdin.on('error', () => finish(null));
    child.stdout.on('error', () => finish(null));

    const send = (message: object) => child.stdin.write(`${JSON.stringify(message)}\n`);
    lines.on('line', (line) => {
      let reply: Record<string, unknown> | undefined;
      try {
        reply = asRecord(JSON.parse(line));
      } catch {
        return;
      }

      if (reply?.id === 1) {
        if (reply.error) {
          finish(null);
        } else {
          send({ method: 'initialized' });
          send({ id: 2, method: 'account/rateLimits/read' });
        }
      } else if (reply?.id === 2) {
        finish(parseCodexUsage(reply.result));
      }
    });

    send({
      id: 1,
      method: 'initialize',
      params: { clientInfo: { name: 'agent-studio', title: 'Agent Studio', version: '1.0.0' } },
    });
  });
}

export function createCodexUsageReader(read = readAppServerUsage) {
  let limits: CodexUsageLimits | null = null;
  let nextReadAt = 0;
  let inFlight: Promise<CodexUsageLimits | null> | undefined;

  return async function getCodexUsage(): Promise<CodexUsageLimits | null> {
    if (Date.now() < nextReadAt) return limits;
    inFlight ??= read().catch(() => null).then((result) => {
      limits = result;
      nextReadAt = Date.now() + USAGE_CACHE_MS;
      inFlight = undefined;
      return result;
    });
    return inFlight;
  };
}
