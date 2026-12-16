import { afterEach, describe, expect, it, vi } from 'vitest';
import { createCodexUsageReader, parseCodexUsage } from '../server/codexUsage.ts';

describe('Codex account usage', () => {
  afterEach(() => vi.useRealTimers());

  it('prefers the official Codex bucket and converts reset seconds to milliseconds', () => {
    const result = parseCodexUsage({
      rateLimits: { primary: { usedPercent: 99 } },
      rateLimitsByLimitId: {
        codex: {
          primary: { usedPercent: 34, windowDurationMins: 300, resetsAt: 1_797_375_721 },
          secondary: { usedPercent: 56, windowDurationMins: 10_080, resetsAt: 1_797_673_533 },
        },
      },
    });
    expect(result).toEqual({
      primary: { usedPercent: 34, durationMinutes: 300, resetsAt: 1_797_375_721_000 },
      secondary: { usedPercent: 56, durationMinutes: 10_080, resetsAt: 1_797_673_533_000 },
    });
  });

  it('handles legacy responses, missing windows, and a valid zero usage', () => {
    expect(parseCodexUsage({ rateLimits: { primary: { usedPercent: 0 } } })).toEqual({
      primary: { usedPercent: 0, durationMinutes: null, resetsAt: null },
      secondary: null,
    });
    expect(parseCodexUsage({ rateLimits: { primary: { usedPercent: null }, secondary: null } })).toBeNull();
    expect(parseCodexUsage({ rateLimits: { limitId: 'other', primary: { usedPercent: 55 } } })).toBeNull();
  });

  it('shares concurrent reads, caches results, and exposes unavailable data after a failed refresh', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(1000);
    const limits = { primary: { usedPercent: 12, durationMinutes: 300, resetsAt: null }, secondary: null };
    const source = vi.fn().mockResolvedValueOnce(limits).mockRejectedValueOnce(new Error('offline'));
    const read = createCodexUsageReader(source);

    expect(await Promise.all([read(), read()])).toEqual([limits, limits]);
    expect(await read()).toEqual(limits);
    expect(source).toHaveBeenCalledTimes(1);

    vi.setSystemTime(31_001);
    expect(await read()).toBeNull();
    expect(await read()).toBeNull();
    expect(source).toHaveBeenCalledTimes(2);
  });
});
