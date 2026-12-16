import { afterEach, describe, expect, it, vi } from 'vitest';
import { createGeminiUsageReader, parseGeminiUsage } from '../server/geminiUsage.ts';

describe('Gemini / Antigravity account usage', () => {
  afterEach(() => vi.useRealTimers());

  it('selects the Gemini Models group, ignores third-party models, and converts remaining_fraction & ISO reset_time', () => {
    const result = parseGeminiUsage({
      status: 'SUCCESS',
      command: {
        name: 'usage',
        data: {
          groups: [
            {
              name: 'Claude and GPT models',
              buckets: [
                { id: '3p-weekly', window: 'weekly', remaining_fraction: 1 },
                { id: '3p-5h', window: '5h', remaining_fraction: 1 },
              ],
            },
            {
              name: 'Gemini Models',
              buckets: [
                {
                  id: 'gemini-weekly',
                  window: 'weekly',
                  remaining_fraction: 0.25,
                  reset_time: '2026-12-21T06:24:18Z',
                },
                {
                  id: 'gemini-5h',
                  window: '5h',
                  remaining_fraction: 0.75,
                  reset_time: '2026-12-15T22:56:27Z',
                },
              ],
            },
          ],
        },
      },
    });

    expect(result).toEqual({
      primary: {
        usedPercent: 25,
        durationMinutes: 300,
        resetsAt: Date.parse('2026-12-15T22:56:27Z'),
      },
      secondary: {
        usedPercent: 75,
        durationMinutes: 10_080,
        resetsAt: Date.parse('2026-12-21T06:24:18Z'),
      },
    });
  });

  it('maps daily/24h buckets, handles zero usage and missing reset_time, and rejects failed or non-Gemini responses', () => {
    expect(
      parseGeminiUsage({
        status: 'SUCCESS',
        command: {
          data: {
            groups: [
              {
                name: 'Gemini Models',
                buckets: [{ id: 'gemini-daily', window: 'daily', remaining_fraction: 1 }],
              },
            ],
          },
        },
      }),
    ).toEqual({
      primary: { usedPercent: 0, durationMinutes: 1_440, resetsAt: null },
      secondary: null,
    });

    expect(
      parseGeminiUsage({
        status: 'ERROR',
        command: {
          data: {
            groups: [
              {
                name: 'Gemini Models',
                buckets: [{ id: 'gemini-5h', window: '5h', remaining_fraction: 0.5 }],
              },
            ],
          },
        },
      }),
    ).toBeNull();

    expect(
      parseGeminiUsage({
        status: 'SUCCESS',
        command: {
          data: {
            groups: [
              {
                name: 'Claude and GPT models',
                buckets: [{ id: '3p-5h', window: '5h', remaining_fraction: 0.5 }],
              },
            ],
          },
        },
      }),
    ).toBeNull();
  });

  it('shares concurrent reads, caches results for 30s, and exposes null after a failed refresh', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(1000);
    const limits = {
      primary: { usedPercent: 20, durationMinutes: 300, resetsAt: null },
      secondary: { usedPercent: 60, durationMinutes: 10_080, resetsAt: null },
    };
    const source = vi.fn().mockResolvedValueOnce(limits).mockRejectedValueOnce(new Error('offline'));
    const read = createGeminiUsageReader(source);

    expect(await Promise.all([read(), read()])).toEqual([limits, limits]);
    expect(await read()).toEqual(limits);
    expect(source).toHaveBeenCalledTimes(1);

    vi.setSystemTime(31_001);
    expect(await read()).toBeNull();
    expect(await read()).toBeNull();
    expect(source).toHaveBeenCalledTimes(2);
  });
});
