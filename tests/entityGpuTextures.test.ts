import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { drawBubbleIso } from '../client/renderer/assets/bubble.ts';
import { OverlaySpriteTextures, ringTint } from '../client/renderer/bubbleTextures.ts';
import { EntitySpriteSheet } from '../client/renderer/entitySpriteSheet.ts';
import { pxOval } from '../client/renderer/pixelArt.ts';
import { RENDER_SCALE } from '../client/renderer/roomLayout.ts';
import { generateCharacterAppearance } from '../client/simulation/seed.ts';

interface FillRectRecord {
  x: number;
  y: number;
  w: number;
  h: number;
  fillStyle: string;
}

function recordingCanvas() {
  const fills: FillRectRecord[] = [];
  let currentFillStyle = '';
  const context = {
    get fillStyle(): string {
      return currentFillStyle;
    },
    set fillStyle(value: string) {
      currentFillStyle = value;
    },
    beginPath: vi.fn(),
    rect: vi.fn(),
    clip: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    translate: vi.fn(),
    clearRect: vi.fn(),
    fillRect: vi.fn((x: number, y: number, w: number, h: number) => {
      fills.push({ x, y, w, h, fillStyle: currentFillStyle });
    }),
    drawImage: vi.fn<(...args: unknown[]) => void>(),
    fills,
    canvas: {
      width: 0,
      height: 0,
      getContext: () => context,
    },
  };
  return context;
}

const canvases: ReturnType<typeof recordingCanvas>[] = [];

beforeEach(() => {
  vi.stubGlobal('document', {
    createElement: () => {
      const recording = recordingCanvas();
      canvases.push(recording);
      return recording.canvas;
    },
  });
});

afterEach(() => {
  canvases.length = 0;
  vi.unstubAllGlobals();
});

describe('EntitySpriteSheet GPU textures', () => {
  it('reuses character and pet GPU textures, uses nearest scaleMode, and batches flush updates', () => {
    const sheet = new EntitySpriteSheet();
    const appearance = generateCharacterAppearance('gpu-dev', 'codex');

    const c1 = sheet.getCharacterSprite(appearance, 'se', 'walk', 0);
    const c1Copy = sheet.getCharacterSprite({ ...appearance }, 'se', 'walk', 40);
    const c2 = sheet.getCharacterSprite(appearance, 'sw', 'walk', 40);
    const p1 = sheet.getPetSprite('cat', 'left', 'play', 0);
    const p1Hit = sheet.getPetSprite('cat', 'left', 'play', 10);
    const p2 = sheet.getPetSprite('cat', 'left', 'bed_nap', 220);

    expect(c1).toBe(c1Copy);
    expect(c1.texture).not.toBe(c2.texture);
    expect(p1).toBe(p1Hit);
    expect(p1.texture).not.toBe(p2.texture);
    expect(canvases).toHaveLength(1);
    expect(canvases[0]!.canvas.width).toBe(640);
    expect(canvases[0]!.canvas.height).toBe(256);

    // All frames on page 0 share the same CanvasSource with nearest filtering and 2x render offsets
    expect(c1.texture.source).toBe(c2.texture.source);
    expect(c1.texture.source).toBe(p1.texture.source);
    expect(c1.texture.source.style.scaleMode).toBe('nearest');
    expect(c1.dx).toBe(-20 * RENDER_SCALE);
    expect(c1.dy).toBe(-26 * RENDER_SCALE);
    expect(c1.scale).toBe(RENDER_SCALE);
    expect(p1.dx).toBe(-20 * RENDER_SCALE);
    expect(p1.dy).toBe(-26 * RENDER_SCALE);
    expect(p1.scale).toBe(RENDER_SCALE);
    expect(c1.texture.frame.width).toBe(40);
    expect(c1.texture.frame.height).toBe(32);

    const updateSpy = vi.spyOn(c1.texture.source, 'update');

    // Multiple newly painted frames on page 0 flush in a single GPU upload
    sheet.flush();
    expect(updateSpy).toHaveBeenCalledTimes(1);

    // Pure cache hits produce 0 GPU uploads on subsequent flushes
    sheet.getCharacterSprite(appearance, 'se', 'walk', 10);
    sheet.getCharacterSprite(appearance, 'sw', 'walk', 10);
    sheet.getPetSprite('cat', 'left', 'play', 20);
    sheet.flush();
    expect(updateSpy).toHaveBeenCalledTimes(1);

    // Painting one new frame marks page 0 dirty again for exactly one more upload
    const c3 = sheet.getCharacterSprite(appearance, 'ne', 'idle', 0);
    expect(c3.texture.source).toBe(c1.texture.source);
    sheet.flush();
    expect(updateSpy).toHaveBeenCalledTimes(2);
    sheet.flush();
    expect(updateSpy).toHaveBeenCalledTimes(2);
  });

  it('only flushes dirty pages when frames spill onto a second atlas page', () => {
    const sheet = new EntitySpriteSheet();
    const poses = ['idle', 'walk', 'sit_coding', 'sit_thinking', 'sit_idle', 'sleep', 'jump', 'drink_coffee'] as const;
    const dirs = ['se', 'sw', 'ne', 'nw'] as const;

    const first = sheet.getCharacterSprite(
      generateCharacterAppearance('page-0', 'codex'), 'se', 'idle', 0,
    );
    const firstSource = first.texture.source;
    const page0UpdateSpy = vi.spyOn(firstSource, 'update');

    // Fill all 128 slots of page 0 (16 x 8)
    const seenTextures = new Set([first.texture]);
    for (let s = 1; seenTextures.size < 128; s += 1) {
      const app = generateCharacterAppearance(`page-${s}`, s % 2 === 0 ? 'codex' : 'antigravity');
      for (const dir of dirs) {
        for (const pose of poses) {
          if (seenTextures.size >= 128) break;
          const draw = sheet.getCharacterSprite(app, dir, pose, 0);
          seenTextures.add(draw.texture);
        }
      }
    }
    expect(canvases).toHaveLength(1);
    sheet.flush();
    expect(page0UpdateSpy).toHaveBeenCalledTimes(1);

    // Frame 129 spills onto a second 640x256 atlas page
    const overflow = sheet.getCharacterSprite(
      generateCharacterAppearance('overflow-dev', 'antigravity'), 'nw', 'jump', 500,
    );
    expect(canvases).toHaveLength(2);
    expect(overflow.texture.source).not.toBe(firstSource);
    const page1UpdateSpy = vi.spyOn(overflow.texture.source, 'update');

    // Only dirty page 1 is uploaded; clean page 0 gets 0 extra updates
    sheet.flush();
    expect(page0UpdateSpy).toHaveBeenCalledTimes(1);
    expect(page1UpdateSpy).toHaveBeenCalledTimes(1);
    sheet.clear();
  });

  it('stays backward-compatible with Canvas2D draws and lazily attaches CanvasSource on GPU demand', () => {
    const sheet = new EntitySpriteSheet();
    const target = recordingCanvas();
    const ctx = target as unknown as CanvasRenderingContext2D;
    const appearance = generateCharacterAppearance('hybrid-dev', 'antigravity');

    sheet.drawCharacter(ctx, 100, 100, appearance, 'se', 'idle', 0);
    // Calling flush before any GPU sprite was requested is a safe no-op
    sheet.flush();

    const sprite = sheet.getCharacterSprite(appearance, 'se', 'idle', 0);
    const updateSpy = vi.spyOn(sprite.texture.source, 'update');
    sheet.flush();
    expect(updateSpy).toHaveBeenCalledTimes(1);
    sheet.flush();
    expect(updateSpy).toHaveBeenCalledTimes(1);
  });

  it('destroys textures and sources on clear() and cleanly allocates fresh ones afterwards', () => {
    const sheet = new EntitySpriteSheet();
    const appearance = generateCharacterAppearance('cleanup-dev', 'codex');

    const charSprite = sheet.getCharacterSprite(appearance, 'se', 'sit_coding', 0);
    const petSprite = sheet.getPetSprite('dog', 'right', 'walking', 0);
    const source = charSprite.texture.source;

    sheet.clear();
    expect(charSprite.texture.destroyed).toBe(true);
    expect(petSprite.texture.destroyed).toBe(true);
    expect(source.destroyed).toBe(true);

    const rebuilt = sheet.getCharacterSprite(appearance, 'se', 'sit_coding', 0);
    expect(rebuilt.texture.destroyed).toBe(false);
    expect(rebuilt.texture.source).not.toBe(source);
    expect(rebuilt.texture.source.destroyed).toBe(false);
  });
});

describe('OverlaySpriteTextures', () => {
  it('caches bubbles by discrete beat and speech-dot keys with zero clipping and exact alignment', () => {
    const overlays = new OverlaySpriteTextures();

    // Static-icon bubble ('wait') depends only on 260ms beat, not 300ms dotN
    const wait0 = overlays.getBubbleSprite('wait', 0);
    const wait100 = overlays.getBubbleSprite('wait', 100);
    const wait520 = overlays.getBubbleSprite('wait', 520); // beat=0, dotN=2
    const wait260 = overlays.getBubbleSprite('wait', 260); // beat=1

    expect(wait0).toBe(wait100);
    expect(wait0).toBe(wait520);
    expect(wait0.texture).not.toBe(wait260.texture);

    // Generic speech bubble depends on both 260ms beat and 300ms dotN (6 frames total)
    const thinkB0D1 = overlays.getBubbleSprite('think', 0);
    const thinkB0D1Hit = overlays.getBubbleSprite('plan', 120); // identical white speech dots
    const thinkB1D1 = overlays.getBubbleSprite('think', 260); // beat=1, dotN=1
    const thinkB1D2 = overlays.getBubbleSprite('think', 300); // beat=1, dotN=2
    const thinkB0D2 = overlays.getBubbleSprite('think', 520); // beat=0, dotN=2
    const thinkB1D3 = overlays.getBubbleSprite('think', 780); // beat=1, dotN=3

    expect(thinkB0D1).toBe(thinkB0D1Hit);
    const distinctGeneric = new Set([
      thinkB0D1.texture,
      thinkB1D1.texture,
      thinkB1D2.texture,
      thinkB0D2.texture,
      thinkB1D3.texture,
    ]);
    expect(distinctGeneric.size).toBe(5);
    expect(wait0.texture.source.style.scaleMode).toBe('nearest');

    // Verify exact pixel alignment & non-clipping for both beat=0 and beat=1 against direct drawBubbleIso
    canvases.length = 0;
    const checkOverlay = new OverlaySpriteTextures();
    for (const [kind, tick] of [['wait', 260], ['coffee', 0], ['think', 300], ['pet', 0]] as const) {
      const beforeCount = canvases[0]?.fills.length ?? 0;
      const sprite = checkOverlay.getBubbleSprite(kind, tick);
      const atlasCanvas = canvases[0]!;
      const painted = atlasCanvas.fills.slice(beforeCount);
      expect(painted.length).toBeGreaterThan(0);

      const { x: fx, y: fy, width: fw, height: fh } = sprite.texture.frame;
      for (const r of painted) {
        expect(r.x).toBeGreaterThanOrEqual(fx);
        expect(r.y).toBeGreaterThanOrEqual(fy);
        expect(r.x + r.w).toBeLessThanOrEqual(fx + fw);
        expect(r.y + r.h).toBeLessThanOrEqual(fy + fh);
      }

      const directCanvas = recordingCanvas();
      const ptX = 140;
      const ptY = 220;
      drawBubbleIso(directCanvas as unknown as CanvasRenderingContext2D, ptX, ptY, kind, tick);
      const mapped = painted.map((r) => ({
        x: ptX + sprite.dx + (r.x - fx),
        y: ptY + sprite.dy + (r.y - fy),
        w: r.w,
        h: r.h,
        fillStyle: r.fillStyle,
      }));
      expect(mapped).toEqual(directCanvas.fills);
    }
    checkOverlay.clear();
    overlays.clear();
  });

  it('shares white outlines across providers and preserves the untinted selection fill', () => {
    expect(ringTint('codex')).toBe(0x2dd4bf);
    expect(ringTint('antigravity')).toBe(0xa78bfa);
    expect(ringTint('pet')).toBe(0xfbbf24);
    expect(ringTint('demo')).toBe(ringTint('pet'));
    const overlays = new OverlaySpriteTextures();
    for (const layer of ['hover', 'selected', 'fill'] as const) {
      const before = canvases[0]?.fills.length ?? 0;
      const ring = overlays.getRingLayer(layer);
      expect(overlays.getRingLayer(layer)).toBe(ring);
      const { x, y, width, height } = ring.texture.frame;
      const painted = canvases[0]!.fills.slice(before);
      for (const rect of painted) {
        expect(rect.x).toBeGreaterThanOrEqual(x);
        expect(rect.y).toBeGreaterThanOrEqual(y);
        expect(rect.x + rect.w).toBeLessThanOrEqual(x + width);
        expect(rect.y + rect.h).toBeLessThanOrEqual(y + height);
      }
      const direct = recordingCanvas();
      pxOval(direct as unknown as CanvasRenderingContext2D, 310, 180 - RENDER_SCALE,
        layer === 'hover' ? 8 : 9, 4, layer === 'fill' ? 'rgba(255,255,255,0.12)' : null,
        layer === 'fill' ? null : '#ffffff');
      expect(painted.map(rect => ({
        ...rect, x: 310 + ring.dx + rect.x - x, y: 180 + ring.dy + rect.y - y,
      }))).toEqual(direct.fills);
    }
    overlays.clear();
  });

  it('batches flush() updates to once per dirty page and cleans up on clear()', () => {
    const overlays = new OverlaySpriteTextures();
    const bubble = overlays.getBubbleSprite('coffee', 0);
    const ring = overlays.getRingLayer('selected');
    expect(bubble.texture.source).toBe(ring.texture.source);

    const updateSpy = vi.spyOn(bubble.texture.source, 'update');
    overlays.flush();
    expect(updateSpy).toHaveBeenCalledTimes(1);

    // Cache hits trigger 0 updates
    overlays.getBubbleSprite('coffee', 50);
    overlays.getRingLayer('selected');
    overlays.flush();
    expect(updateSpy).toHaveBeenCalledTimes(1);

    // New entry triggers 1 update
    overlays.getBubbleSprite('qa', 0);
    overlays.flush();
    expect(updateSpy).toHaveBeenCalledTimes(2);

    const source = bubble.texture.source;
    overlays.clear();
    expect(bubble.texture.destroyed).toBe(true);
    expect(ring.texture.destroyed).toBe(true);
    expect(source.destroyed).toBe(true);

    // Clean re-allocation after clear
    const fresh = overlays.getBubbleSprite('coffee', 0);
    expect(fresh.texture.destroyed).toBe(false);
    expect(fresh.texture.source).not.toBe(source);
    expect(fresh.texture.source.destroyed).toBe(false);
  });
});
