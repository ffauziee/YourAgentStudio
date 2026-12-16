import type { Texture } from 'pixi.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ISO_PALETTES } from '../client/renderer/assets/palette.ts';
import { createRoomIso } from '../client/renderer/isometric.ts';
import {
  clearWallOverlayCaches,
  drawCachedFrontCutawayRim,
  drawCachedWallFixtures,
  drawCachedWindowShafts,
  emitCachedWallFixtureSprites,
  getFrontCutawayRimTexture,
  getWindowShaftsTexture,
  wallFixturesFrameKey,
} from '../client/renderer/roomArchitecture.ts';
import {
  DIORAMA_CANVAS_H,
  DIORAMA_CANVAS_W,
  WALL_SCONCES,
} from '../client/renderer/roomLayout.ts';

interface RecordingCanvasContext {
  imageSmoothingEnabled: boolean;
  fillStyle: string;
  clearRect: ReturnType<typeof vi.fn>;
  fillRect: ReturnType<typeof vi.fn<(x: number, y: number, w: number, h: number) => void>>;
  drawImage: ReturnType<typeof vi.fn<(...args: unknown[]) => void>>;
  canvas: {
    width: number;
    height: number;
    getContext: () => RecordingCanvasContext;
  };
}

function createRecordingCanvas(): RecordingCanvasContext {
  const context: RecordingCanvasContext = {
    imageSmoothingEnabled: true,
    fillStyle: '',
    clearRect: vi.fn(),
    fillRect: vi.fn<(x: number, y: number, w: number, h: number) => void>(),
    drawImage: vi.fn<(...args: unknown[]) => void>(),
    canvas: {
      width: 0,
      height: 0,
      getContext: () => context,
    },
  };
  return context;
}

function assertAllFillRectsInBounds(rec: RecordingCanvasContext): void {
  expect(rec.fillRect.mock.calls.length).toBeGreaterThan(0);
  for (const [x, y, w, h] of rec.fillRect.mock.calls) {
    expect(x).toBeGreaterThanOrEqual(0);
    expect(y).toBeGreaterThanOrEqual(0);
    expect(x + w).toBeLessThanOrEqual(rec.canvas.width);
    expect(y + h).toBeLessThanOrEqual(rec.canvas.height);
  }
}

const offscreenCanvases: RecordingCanvasContext[] = [];

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-06-01T12:00:00.100Z'));
  clearWallOverlayCaches();
  offscreenCanvases.length = 0;
  vi.stubGlobal('document', {
    createElement: () => {
      const rec = createRecordingCanvas();
      offscreenCanvases.push(rec);
      return rec.canvas;
    },
  });
});

afterEach(() => {
  clearWallOverlayCaches();
  offscreenCanvases.length = 0;
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('wall overlay and fixture caches', () => {
  it('caches dithered window light shafts per timeMode and invalidates on clear', () => {
    const iso = createRoomIso();
    const target = createRecordingCanvas();
    const ctx = target as unknown as CanvasRenderingContext2D;

    drawCachedWindowShafts(ctx, iso, 'morning');
    expect(offscreenCanvases).toHaveLength(1);
    expect(offscreenCanvases[0]!.canvas.width).toBe(DIORAMA_CANVAS_W);
    expect(offscreenCanvases[0]!.canvas.height).toBe(DIORAMA_CANVAS_H);
    const initialFillCount = offscreenCanvases[0]!.fillRect.mock.calls.length;
    expect(initialFillCount).toBeGreaterThan(1000);

    // Repeat call for same timeMode reuses cached canvas with zero additional fillRect work
    drawCachedWindowShafts(ctx, iso, 'morning');
    expect(offscreenCanvases).toHaveLength(1);
    expect(offscreenCanvases[0]!.fillRect).toHaveBeenCalledTimes(initialFillCount);
    expect(target.drawImage).toHaveBeenCalledTimes(2);
    expect(target.drawImage.mock.calls[0]).toEqual([offscreenCanvases[0]!.canvas, 0, 0]);
    expect(target.drawImage.mock.calls[1]).toEqual([offscreenCanvases[0]!.canvas, 0, 0]);

    // Switching timeMode creates a separate cached canvas
    drawCachedWindowShafts(ctx, iso, 'night');
    expect(offscreenCanvases).toHaveLength(2);
    expect(target.drawImage.mock.calls[2]).toEqual([offscreenCanvases[1]!.canvas, 0, 0]);

    // Clearing invalidates all cached shafts
    clearWallOverlayCaches();
    drawCachedWindowShafts(ctx, iso, 'morning');
    expect(offscreenCanvases).toHaveLength(3);
  });

  it('caches front cutaway rim per palette and invalidates on clear', () => {
    const iso = createRoomIso();
    const target = createRecordingCanvas();
    const ctx = target as unknown as CanvasRenderingContext2D;

    drawCachedFrontCutawayRim(ctx, iso, ISO_PALETTES.amber);
    expect(offscreenCanvases).toHaveLength(1);
    expect(offscreenCanvases[0]!.canvas.width).toBe(DIORAMA_CANVAS_W);
    expect(offscreenCanvases[0]!.canvas.height).toBe(DIORAMA_CANVAS_H);
    const initialFills = offscreenCanvases[0]!.fillRect.mock.calls.length;
    expect(initialFills).toBeGreaterThan(0);

    // Same palette reuses cached canvas
    drawCachedFrontCutawayRim(ctx, iso, ISO_PALETTES.amber);
    expect(offscreenCanvases).toHaveLength(1);
    expect(offscreenCanvases[0]!.fillRect).toHaveBeenCalledTimes(initialFills);
    expect(target.drawImage).toHaveBeenCalledTimes(2);
    expect(target.drawImage.mock.calls[0]).toEqual([offscreenCanvases[0]!.canvas, 0, 0]);

    // Distinct wall palette creates its own cached rim
    drawCachedFrontCutawayRim(ctx, iso, ISO_PALETTES.sunset);
    expect(offscreenCanvases).toHaveLength(2);
    expect(target.drawImage.mock.calls[2]).toEqual([offscreenCanvases[1]!.canvas, 0, 0]);

    // Clearing invalidates cached rims
    clearWallOverlayCaches();
    drawCachedFrontCutawayRim(ctx, iso, ISO_PALETTES.amber);
    expect(offscreenCanvases).toHaveLength(3);
  });

  it('caches clock (1s), chart board (200ms), and 4 shared sconce frames without clipping', () => {
    const iso = createRoomIso();
    const target = createRecordingCanvas();
    const ctx = target as unknown as CanvasRenderingContext2D;

    // First draw creates: 1 clock + 1 chart + 4 shared sconce frames = 6 offscreen canvases
    drawCachedWallFixtures(ctx, iso, 'night', 0);
    expect(offscreenCanvases).toHaveLength(6);

    const clockCanvas = offscreenCanvases[0]!;
    const chartCanvas = offscreenCanvases[1]!;
    const sconceCanvases = offscreenCanvases.slice(2, 6);

    expect(clockCanvas.clearRect).toHaveBeenCalledTimes(1);
    expect(chartCanvas.clearRect).toHaveBeenCalledTimes(1);

    // Verify zero clipping on clock, chart, and all 4 night sconce glow frames
    assertAllFillRectsInBounds(clockCanvas);
    assertAllFillRectsInBounds(chartCanvas);
    for (const sconce of sconceCanvases) {
      assertAllFillRectsInBounds(sconce);
    }

    // 1 clock + 1 chart + 7 sconces = 9 blits per frame
    const blitsPerFrame = 2 + WALL_SCONCES.length;
    expect(target.drawImage).toHaveBeenCalledTimes(blitsPerFrame);

    // All 7 sconces blit from the 4 shared sconce canvases, staggered across sconces
    const sconceBlitSources = target.drawImage.mock.calls.slice(2, blitsPerFrame).map((c) => c[0]);
    const sconceCanvasSet = new Set(sconceCanvases.map((s) => s.canvas));
    for (const src of sconceBlitSources) {
      expect(sconceCanvasSet.has(src as RecordingCanvasContext['canvas'])).toBe(true);
    }
    expect(new Set(sconceBlitSources).size).toBe(4);

    const sconceFillCounts = sconceCanvases.map((s) => s.fillRect.mock.calls.length);

    // Same second and same 200ms bucket: ZERO repaints on any fixture
    drawCachedWallFixtures(ctx, iso, 'night', 150);
    expect(offscreenCanvases).toHaveLength(6);
    expect(clockCanvas.clearRect).toHaveBeenCalledTimes(1);
    expect(chartCanvas.clearRect).toHaveBeenCalledTimes(1);
    expect(sconceCanvases.map((s) => s.fillRect.mock.calls.length)).toEqual(sconceFillCounts);

    // Crossing 200ms boundary: ONLY chart repaints (in place), clock & sconces stay cached
    drawCachedWallFixtures(ctx, iso, 'night', 200);
    expect(offscreenCanvases).toHaveLength(6);
    expect(clockCanvas.clearRect).toHaveBeenCalledTimes(1);
    expect(chartCanvas.clearRect).toHaveBeenCalledTimes(2);
    expect(sconceCanvases.map((s) => s.fillRect.mock.calls.length)).toEqual(sconceFillCounts);

    // Crossing 400ms boundary: sconce phase advances via pre-baked frames with zero fillRect repaints
    drawCachedWallFixtures(ctx, iso, 'night', 400);
    expect(offscreenCanvases).toHaveLength(6);
    expect(chartCanvas.clearRect).toHaveBeenCalledTimes(3);
    expect(clockCanvas.clearRect).toHaveBeenCalledTimes(1);
    expect(sconceCanvases.map((s) => s.fillRect.mock.calls.length)).toEqual(sconceFillCounts);
    const nextSconceBlitSources = target.drawImage.mock.calls
      .slice(blitsPerFrame * 3 + 2, blitsPerFrame * 4)
      .map((c) => c[0]);
    expect(nextSconceBlitSources[0]).not.toBe(sconceBlitSources[0]);

    // Advancing wall clock by 1 second: ONLY clock repaints (in place)
    vi.setSystemTime(new Date('2026-06-01T12:00:01.100Z'));
    drawCachedWallFixtures(ctx, iso, 'night', 450);
    expect(offscreenCanvases).toHaveLength(6);
    expect(clockCanvas.clearRect).toHaveBeenCalledTimes(2);
    expect(chartCanvas.clearRect).toHaveBeenCalledTimes(3);

    // Switching timeMode allocates 4 new sconce frames while keeping clock & chart canvases
    drawCachedWallFixtures(ctx, iso, 'morning', 450);
    expect(offscreenCanvases).toHaveLength(10);
    expect(clockCanvas.clearRect).toHaveBeenCalledTimes(2);
    expect(chartCanvas.clearRect).toHaveBeenCalledTimes(3);

    // Clearing caches forces fresh offscreen buffers on next draw
    clearWallOverlayCaches();
    drawCachedWallFixtures(ctx, iso, 'night', 450);
    expect(offscreenCanvases).toHaveLength(16);
  });

  it('produces stable wallFixturesFrameKey within buckets and updates on boundary changes', () => {
    const base = wallFixturesFrameKey('night', 0);
    expect(wallFixturesFrameKey('night', 199)).toBe(base);
    expect(wallFixturesFrameKey('night', 200)).not.toBe(base);
    expect(wallFixturesFrameKey('morning', 0)).not.toBe(base);

    vi.setSystemTime(new Date('2026-06-01T12:00:01.100Z'));
    expect(wallFixturesFrameKey('night', 0)).not.toBe(base);
  });

  it('emits cached GPU wall fixture sprites, updates sources only on repaint, and destroys textures on clear', () => {
    const iso = createRoomIso();
    const emitted: Array<{ texture: Texture; x: number; y: number }> = [];
    const emit = (texture: Texture, x: number, y: number) => {
      emitted.push({ texture, x, y });
    };

    emitCachedWallFixtureSprites(emit, iso, 'night', 0);
    expect(offscreenCanvases).toHaveLength(6);
    expect(emitted).toHaveLength(2 + WALL_SCONCES.length);

    const clockTex = emitted[0]!.texture;
    const chartTex = emitted[1]!.texture;
    const sconceTexes = new Set(emitted.slice(2).map((e) => e.texture));
    expect(sconceTexes.size).toBe(4);
    expect(clockTex.source.scaleMode).toBe('nearest');
    expect(chartTex.source.scaleMode).toBe('nearest');

    const clockUpdate = vi.spyOn(clockTex.source, 'update');
    const chartUpdate = vi.spyOn(chartTex.source, 'update');
    const sconceUpdates = [...sconceTexes].map((t) => vi.spyOn(t.source, 'update'));

    // Same second and same 200ms bucket: zero source updates
    emitted.length = 0;
    emitCachedWallFixtureSprites(emit, iso, 'night', 150);
    expect(emitted[0]!.texture).toBe(clockTex);
    expect(emitted[1]!.texture).toBe(chartTex);
    expect(clockUpdate).not.toHaveBeenCalled();
    expect(chartUpdate).not.toHaveBeenCalled();
    expect(sconceUpdates.every((spy) => spy.mock.calls.length === 0)).toBe(true);

    // Crossing 200ms boundary: only chart texture source updates
    emitCachedWallFixtureSprites(emit, iso, 'night', 200);
    expect(clockUpdate).not.toHaveBeenCalled();
    expect(chartUpdate).toHaveBeenCalledTimes(1);
    expect(sconceUpdates.every((spy) => spy.mock.calls.length === 0)).toBe(true);

    // Crossing 400ms boundary: sconce phase rotates with zero source updates
    emitCachedWallFixtureSprites(emit, iso, 'night', 400);
    expect(clockUpdate).not.toHaveBeenCalled();
    expect(chartUpdate).toHaveBeenCalledTimes(2);
    expect(sconceUpdates.every((spy) => spy.mock.calls.length === 0)).toBe(true);

    // Advancing wall clock by 1s: only clock texture source updates
    vi.setSystemTime(new Date('2026-06-01T12:00:01.100Z'));
    emitCachedWallFixtureSprites(emit, iso, 'night', 450);
    expect(clockUpdate).toHaveBeenCalledTimes(1);
    expect(chartUpdate).toHaveBeenCalledTimes(2);

    // Clearing destroys all cached GPU textures and their sources
    clearWallOverlayCaches();
    expect(clockTex.destroyed).toBe(true);
    expect(chartTex.destroyed).toBe(true);
    for (const tex of sconceTexes) {
      expect(tex.destroyed).toBe(true);
    }
  });

  it('caches GPU textures for window shafts and front cutaway rim and destroys them on clear', () => {
    const iso = createRoomIso();
    const shaftA = getWindowShaftsTexture(iso, 'morning');
    const shaftB = getWindowShaftsTexture(iso, 'morning');
    const shaftNight = getWindowShaftsTexture(iso, 'night');
    expect(shaftA).toBe(shaftB);
    expect(shaftA).not.toBe(shaftNight);
    expect(shaftA.source.scaleMode).toBe('nearest');
    expect(shaftA.width).toBe(DIORAMA_CANVAS_W);
    expect(shaftA.height).toBe(DIORAMA_CANVAS_H);

    const rimA = getFrontCutawayRimTexture(iso, ISO_PALETTES.amber);
    const rimB = getFrontCutawayRimTexture(iso, ISO_PALETTES.amber);
    const rimSunset = getFrontCutawayRimTexture(iso, ISO_PALETTES.sunset);
    expect(rimA).toBe(rimB);
    expect(rimA).not.toBe(rimSunset);
    expect(rimA.source.scaleMode).toBe('nearest');
    expect(rimA.width).toBe(DIORAMA_CANVAS_W);
    expect(rimA.height).toBe(DIORAMA_CANVAS_H);

    const shaftUpdate = vi.spyOn(shaftA.source, 'update');
    const rimUpdate = vi.spyOn(rimA.source, 'update');
    expect(getWindowShaftsTexture(iso, 'morning')).toBe(shaftA);
    expect(getFrontCutawayRimTexture(iso, ISO_PALETTES.amber)).toBe(rimA);
    expect(shaftUpdate).not.toHaveBeenCalled();
    expect(rimUpdate).not.toHaveBeenCalled();

    clearWallOverlayCaches();
    expect(shaftA.destroyed).toBe(true);
    expect(shaftNight.destroyed).toBe(true);
    expect(rimA.destroyed).toBe(true);
    expect(rimSunset.destroyed).toBe(true);
  });
});
