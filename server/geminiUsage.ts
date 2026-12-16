import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import type { GeminiUsageLimits, GeminiUsageWindow } from '../shared/protocol.ts';

const USAGE_CACHE_MS = 30_000;
const REQUEST_TIMEOUT_MS = 10_000;
const FIVE_HOUR_MINS = 300;
const DAILY_MINS = 1_440;
const WEEKLY_MINS = 10_080;

function asRecord(value: unknown): Record<string, unknown> | undefined {
  if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
}

function parseIsoTimestamp(value: unknown): number | null {
  if (typeof value !== 'string' || value.trim().length === 0) return null;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function parseBucket(
  value: unknown,
): { slot: 'primary' | 'secondary'; window: GeminiUsageWindow } | null {
  const bucket = asRecord(value);
  if (!bucket) return null;

  const remaining = bucket.remaining_fraction;
  const usedRaw =
    typeof remaining === 'number' && Number.isFinite(remaining)
      ? (1 - remaining) * 100
      : typeof bucket.usedPercent === 'number' && Number.isFinite(bucket.usedPercent)
        ? bucket.usedPercent
        : null;
  if (usedRaw === null) return null;

  const winTag = typeof bucket.window === 'string' ? bucket.window.toLowerCase() : '';
  const idTag = typeof bucket.id === 'string' ? bucket.id.toLowerCase() : '';

  let slot: 'primary' | 'secondary' | null = null;
  let durationMinutes: number | null = null;

  if (winTag === 'weekly' || winTag === '7d' || idTag.includes('weekly')) {
    slot = 'secondary';
    durationMinutes = WEEKLY_MINS;
  } else if (winTag === 'daily' || winTag === '24h' || winTag === '1d' || idTag.includes('daily')) {
    slot = 'primary';
    durationMinutes = DAILY_MINS;
  } else if (winTag === '5h' || idTag.includes('5h')) {
    slot = 'primary';
    durationMinutes = FIVE_HOUR_MINS;
  } else {
    return null;
  }

  return {
    slot,
    window: {
      usedPercent: Math.max(0, Math.min(100, usedRaw)),
      durationMinutes,
      resetsAt: parseIsoTimestamp(bucket.reset_time),
    },
  };
}

function isGeminiGroup(group: Record<string, unknown>): boolean {
  const name = typeof group.name === 'string' ? group.name : '';
  if (/gemini/i.test(name)) return true;
  const buckets = Array.isArray(group.buckets) ? group.buckets : [];
  return buckets.some((entry) => {
    const id = asRecord(entry)?.id;
    return typeof id === 'string' && id.toLowerCase().startsWith('gemini');
  });
}

export function parseGeminiUsage(result: unknown): GeminiUsageLimits | null {
  const root = asRecord(result);
  if (!root) return null;
  if (typeof root.status === 'string' && root.status !== 'SUCCESS') return null;

  const command = asRecord(root.command);
  const data = asRecord(command?.data) ?? asRecord(root.data) ?? root;
  const groups = Array.isArray(data.groups) ? data.groups : [];

  const targetGroup = groups
    .map(asRecord)
    .find((group): group is Record<string, unknown> => group !== undefined && isGeminiGroup(group));

  const buckets = Array.isArray(targetGroup?.buckets) ? targetGroup.buckets : [];
  let primary: GeminiUsageWindow | null = null;
  let secondary: GeminiUsageWindow | null = null;

  for (const rawBucket of buckets) {
    const parsed = parseBucket(rawBucket);
    if (!parsed) continue;
    if (parsed.slot === 'primary' && !primary) {
      primary = parsed.window;
    } else if (parsed.slot === 'secondary' && !secondary) {
      secondary = parsed.window;
    }
  }

  return primary || secondary ? { primary, secondary } : null;
}

function agyExecutable(): string {
  if (process.platform === 'win32') {
    const appData = process.env.LOCALAPPDATA || path.join(homedir(), 'AppData', 'Local');
    const cli = path.join(appData, 'agy', 'bin', 'agy.exe');
    if (existsSync(cli)) return cli;
  }
  return 'agy';
}

function readAgyCliUsage(): Promise<GeminiUsageLimits | null> {
  return new Promise((resolve) => {
    const child = spawn(agyExecutable(), ['usage', '--json'], {
      cwd: homedir(),
      stdio: ['ignore', 'pipe', 'ignore'],
      windowsHide: true,
    });
    const chunks: Buffer[] = [];
    let settled = false;
    const finish = (limits: GeminiUsageLimits | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      child.kill();
      resolve(limits);
    };
    const timer = setTimeout(() => finish(null), REQUEST_TIMEOUT_MS);
    child.once('error', () => finish(null));
    child.stdout.on('error', () => finish(null));
    child.stdout.on('data', (chunk: Buffer | string) => {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    });
    child.once('close', (code) => {
      if (code !== 0) {
        finish(null);
        return;
      }
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      try {
        finish(parseGeminiUsage(JSON.parse(raw)));
      } catch {
        finish(null);
      }
    });
  });
}

export function createGeminiUsageReader(read = readAgyCliUsage) {
  let limits: GeminiUsageLimits | null = null;
  let nextReadAt = 0;
  let inFlight: Promise<GeminiUsageLimits | null> | undefined;

  return async function getGeminiUsage(): Promise<GeminiUsageLimits | null> {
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
