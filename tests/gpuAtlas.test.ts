import { Container, Texture } from 'pixi.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GpuTextureAtlas, SpritePool } from '../client/renderer/gpuAtlas.ts';

interface MockCanvasContext {
  imageSmoothingEnabled: boolean;
  save: ReturnType<typeof vi.fn>;
  restore: ReturnType<typeof vi.fn>;
  beginPath: ReturnType<typeof vi.fn>;
  rect: ReturnType<typeof vi.fn<(x: number, y: number, w: number, h: number) => void>>;
  clip: ReturnType<typeof vi.fn>;
  clearRect: ReturnType<typeof vi.fn<(x: number, y: number, w: number, h: number) => void>>;
  fillRect: ReturnType<typeof vi.fn<(x: number, y: number, w: number, h: number) => void>>;
  translate: ReturnType<typeof vi.fn<(x: number, y: number) => void>>;
  canvas: {
    width: number;
    height: number;
    getContext: (id: string) => MockCanvasContext | null;
  };
}

function createMockCanvas(): MockCanvasContext {
  const ctx: MockCanvasContext = {
    imageSmoothingEnabled: true,
    save: vi.fn(),
    restore: vi.fn(),
    beginPath: vi.fn(),
    rect: vi.fn<(x: number, y: number, w: number, h: number) => void>(),
    clip: vi.fn(),
    clearRect: vi.fn<(x: number, y: number, w: number, h: number) => void>(),
    fillRect: vi.fn<(x: number, y: number, w: number, h: number) => void>(),
    translate: vi.fn<(x: number, y: number) => void>(),
    canvas: {
      width: 0,
      height: 0,
      getContext: (id: string) => (id === '2d' ? ctx : null),
    },
  };
  return ctx;
}

const createdCanvases: MockCanvasContext[] = [];

beforeEach(() => {
  createdCanvases.length = 0;
  vi.stubGlobal('document', {
    createElement: (tag: string) => {
      if (tag !== 'canvas') {
        throw new Error(`Unexpected tag: ${tag}`);
      }
      const mock = createMockCanvas();
      createdCanvases.push(mock);
      return mock.canvas;
    },
  });
});

afterEach(() => {
  createdCanvases.length = 0;
  vi.unstubAllGlobals();
});

describe('GpuTextureAtlas', () => {
  it('packs sprites onto shelves with 1px gutter separation and nearest scaleMode', () => {
    const atlas = new GpuTextureAtlas(128);
    const paintCoords: Array<[number, number]> = [];

    const a = atlas.pack(50, 30, -10, -20, (ctx, x, y) => {
      paintCoords.push([x, y]);
      ctx.fillRect(x, y, 50, 30);
    });
    const b = atlas.pack(50, 40, -5, -15, (ctx, x, y) => {
      paintCoords.push([x, y]);
      ctx.fillRect(x, y, 50, 40);
    });
    // Does not fit horizontally (50 + 1 + 50 + 1 + 40 = 142 > 128), moves to shelf 2
    const c = atlas.pack(40, 25, 0, 0, (ctx, x, y) => {
      paintCoords.push([x, y]);
      ctx.fillRect(x, y, 40, 25);
    });
    // Fits into sealed shelf 1? Shelf 1 has nextX = 102, remaining = 26 -> fits 20x35!
    const d = atlas.pack(20, 35, 1, 2, (ctx, x, y) => {
      paintCoords.push([x, y]);
      ctx.fillRect(x, y, 20, 35);
    });

    expect(atlas.pageCount).toBe(1);
    expect(createdCanvases).toHaveLength(1);
    expect(createdCanvases[0]!.canvas.width).toBe(128);
    expect(createdCanvases[0]!.canvas.height).toBe(128);
    expect(a.texture.source.scaleMode).toBe('nearest');
    expect(a.texture.source).toBe(b.texture.source);
    expect(a.texture.source).toBe(c.texture.source);
    expect(a.texture.source).toBe(d.texture.source);

    expect(a).toMatchObject({ dx: -10, dy: -20, width: 50, height: 30 });
    expect(a.texture.frame).toMatchObject({ x: 0, y: 0, width: 50, height: 30 });
    // 1px horizontal gutter after a (width 50 -> x = 51)
    expect(b.texture.frame).toMatchObject({ x: 51, y: 0, width: 50, height: 40 });
    // 1px vertical gutter after shelf 1 max height (40 -> y = 41)
    expect(c.texture.frame).toMatchObject({ x: 0, y: 41, width: 40, height: 25 });
    // Packed into remaining space on shelf 1 with 1px horizontal gutter after b (51 + 50 + 1 = 102)
    expect(d.texture.frame).toMatchObject({ x: 102, y: 0, width: 20, height: 35 });

    expect(paintCoords).toEqual([
      [0, 0],
      [51, 0],
      [0, 41],
      [102, 0],
    ]);

    // Verify every pair of packed rects has at least 1px gutter separation
    const frames = [a, b, c, d].map((r) => r.texture.frame);
    for (let i = 0; i < frames.length; i += 1) {
      for (let j = i + 1; j < frames.length; j += 1) {
        const f1 = frames[i]!;
        const f2 = frames[j]!;
        const separatedX = f1.x + f1.width + 1 <= f2.x || f2.x + f2.width + 1 <= f1.x;
        const separatedY = f1.y + f1.height + 1 <= f2.y || f2.y + f2.height + 1 <= f1.y;
        expect(separatedX || separatedY).toBe(true);
      }
    }

    // Verify clipping & save/restore happened around every paint
    const pageCtx = createdCanvases[0]!;
    expect(pageCtx.save).toHaveBeenCalledTimes(4);
    expect(pageCtx.clip).toHaveBeenCalledTimes(4);
    expect(pageCtx.restore).toHaveBeenCalledTimes(4);
    expect(pageCtx.rect.mock.calls).toEqual([
      [0, 0, 50, 30],
      [51, 0, 50, 40],
      [0, 41, 40, 25],
      [102, 0, 20, 35],
    ]);
  });

  it('restores canvas state if a pack paint callback throws', () => {
    const atlas = new GpuTextureAtlas(128);
    expect(() =>
      atlas.pack(32, 32, 0, 0, () => {
        throw new Error('paint boom');
      }),
    ).toThrow('paint boom');
    expect(createdCanvases[0]!.save).toHaveBeenCalledTimes(1);
    expect(createdCanvases[0]!.restore).toHaveBeenCalledTimes(1);
  });

  it('overflows to a new page when current page is full and handles oversized standalone pages', () => {
    const atlas = new GpuTextureAtlas(100);

    const first = atlas.pack(60, 60, 0, 0, () => {});
    expect(atlas.pageCount).toBe(1);

    // 60 + 1 + 60 = 121 > 100 in both X and Y -> must open page 2
    const second = atlas.pack(60, 60, 0, 0, () => {});
    expect(atlas.pageCount).toBe(2);
    expect(second.texture.source).not.toBe(first.texture.source);
    expect(second.texture.frame).toMatchObject({ x: 0, y: 0, width: 60, height: 60 });

    // Oversized item (> pageSize) falls back to a standalone page sized to the item
    const huge = atlas.pack(180, 90, -10, -5, () => {});
    expect(atlas.pageCount).toBe(3);
    expect(huge.texture.source.width).toBe(180);
    expect(huge.texture.source.height).toBe(90);
    expect(huge.texture.frame).toMatchObject({ x: 0, y: 0, width: 180, height: 90 });
    expect(createdCanvases[2]!.canvas.width).toBe(180);
    expect(createdCanvases[2]!.canvas.height).toBe(90);

    // Subsequent small item should pack onto an existing normal page (page 1 or 2), not the standalone page
    const small = atlas.pack(20, 20, 0, 0, () => {});
    expect(atlas.pageCount).toBe(3);
    expect(small.texture.source).toBe(first.texture.source);
  });

  it('batches flush() updates once per dirty page and uploads nothing when clean', () => {
    const atlas = new GpuTextureAtlas(256);

    const r1 = atlas.pack(40, 40, 0, 0, () => {});
    const updateSpy = vi.spyOn(r1.texture.source, 'update');
    atlas.pack(40, 40, 0, 0, () => {});
    atlas.pack(40, 40, 0, 0, () => {});

    expect(updateSpy).not.toHaveBeenCalled();

    atlas.flush();
    expect(updateSpy).toHaveBeenCalledTimes(1);

    // Steady-state frames: 0 uploads when clean
    atlas.flush();
    atlas.flush();
    expect(updateSpy).toHaveBeenCalledTimes(1);

    // Packing another item marks the page dirty again for one more upload
    atlas.pack(30, 30, 0, 0, () => {});
    atlas.flush();
    expect(updateSpy).toHaveBeenCalledTimes(2);
  });

  it('isolates allocateDynamic slots from static pages so dynamic repaints never re-upload static pages', () => {
    const atlas = new GpuTextureAtlas(512);

    const staticRegion = atlas.pack(64, 64, -12, -24, () => {});
    const staticUpdateSpy = vi.spyOn(staticRegion.texture.source, 'update');
    atlas.flush();
    expect(staticUpdateSpy).toHaveBeenCalledTimes(1);
    expect(atlas.pageCount).toBe(1);

    const dyn = atlas.allocateDynamic(48, 72, -16, -40);
    expect(atlas.pageCount).toBe(1);
    expect(dyn.width).toBe(48);
    expect(dyn.height).toBe(72);
    expect(dyn.dx).toBe(-16);
    expect(dyn.dy).toBe(-40);
    expect(dyn.texture.source).not.toBe(staticRegion.texture.source);
    expect(dyn.texture.source.scaleMode).toBe('nearest');
    expect(dyn.texture.source.width).toBe(48);
    expect(dyn.texture.source.height).toBe(72);

    const dynUpdateSpy = vi.spyOn(dyn.texture.source, 'update');

    // Flushing before any repaint uploads nothing
    atlas.flush();
    expect(dynUpdateSpy).toHaveBeenCalledTimes(0);
    expect(staticUpdateSpy).toHaveBeenCalledTimes(1);

    // Multiple repaints before flush coalesce into 1 dynamic upload and 0 static page uploads
    const dynCtx = createdCanvases[1]!;
    dyn.repaint((ctx, x, y) => {
      expect(x).toBe(0);
      expect(y).toBe(0);
      ctx.translate(10, 10);
      ctx.fillRect(0, 0, 10, 10);
    });
    dyn.repaint((ctx, x, y) => {
      expect(x).toBe(0);
      expect(y).toBe(0);
      ctx.fillRect(2, 2, 8, 8);
    });
    expect(dynCtx.clearRect).toHaveBeenCalledTimes(2);
    expect(dynCtx.clearRect).toHaveBeenNthCalledWith(1, 0, 0, 48, 72);
    expect(dynCtx.clearRect).toHaveBeenNthCalledWith(2, 0, 0, 48, 72);
    expect(dynCtx.save).toHaveBeenCalledTimes(2);
    expect(dynCtx.restore).toHaveBeenCalledTimes(2);

    atlas.flush();
    expect(dynUpdateSpy).toHaveBeenCalledTimes(1);
    expect(staticUpdateSpy).toHaveBeenCalledTimes(1);

    // Clean frame uploads nothing
    atlas.flush();
    expect(dynUpdateSpy).toHaveBeenCalledTimes(1);
    expect(staticUpdateSpy).toHaveBeenCalledTimes(1);

    // Destroying dynamic slot cleans up texture & source and ignores further repaints/flushes
    const dynSource = dyn.texture.source;
    dyn.destroy();
    expect(dyn.texture.destroyed).toBe(true);
    expect(dynSource.destroyed).toBe(true);

    dyn.repaint((ctx) => ctx.fillRect(0, 0, 1, 1));
    expect(dynCtx.clearRect).toHaveBeenCalledTimes(2);
    atlas.flush();
    expect(dynUpdateSpy).toHaveBeenCalledTimes(1);

    // Idempotent second destroy
    expect(() => dyn.destroy()).not.toThrow();
  });

  it('destroys all static textures, page sources, and dynamic slots on clear()', () => {
    const atlas = new GpuTextureAtlas(128);
    const r1 = atlas.pack(60, 70, 0, 0, () => {});
    const r2 = atlas.pack(60, 70, 0, 0, () => {});
    const r3 = atlas.pack(60, 70, 0, 0, () => {});
    const dyn = atlas.allocateDynamic(32, 32, 0, 0);
    dyn.repaint(() => {});

    const page1Source = r1.texture.source;
    const page2Source = r3.texture.source;
    const dynSource = dyn.texture.source;

    expect(r1.texture.source).toBe(r2.texture.source);
    expect(page1Source).not.toBe(page2Source);
    expect(atlas.pageCount).toBe(2);

    atlas.clear();

    expect(atlas.pageCount).toBe(0);
    expect(r1.texture.destroyed).toBe(true);
    expect(r2.texture.destroyed).toBe(true);
    expect(r3.texture.destroyed).toBe(true);
    expect(page1Source.destroyed).toBe(true);
    expect(page2Source.destroyed).toBe(true);
    expect(dyn.texture.destroyed).toBe(true);
    expect(dynSource.destroyed).toBe(true);

    // Atlas remains cleanly usable after clear()
    const fresh = atlas.pack(32, 32, 0, 0, () => {});
    expect(atlas.pageCount).toBe(1);
    expect(fresh.texture.destroyed).toBe(false);
    expect(fresh.texture.source.destroyed).toBe(false);
  });
});

describe('SpritePool', () => {
  it('reuses pooled sprites across frames, rounds positions, and hides trailing sprites', () => {
    const container = new Container();
    const addChildSpy = vi.spyOn(container, 'addChild');
    const removeChildSpy = vi.spyOn(container, 'removeChild');
    const pool = new SpritePool(container);

    const atlas = new GpuTextureAtlas(128);
    const t1 = atlas.pack(16, 16, 0, 0, () => {}).texture;
    const t2 = atlas.pack(16, 16, 0, 0, () => {}).texture;
    const t3 = atlas.pack(16, 16, 0, 0, () => {}).texture;

    // Frame 1: emit 3 sprites
    pool.begin();
    const s0 = pool.emit(t1, 10.4, 20.6, 1, 0x2dd4bf);
    expect(s0.tint).toBe(0x2dd4bf);
    const s1 = pool.emit(t2, 30.5, 40.2, 2);
    const s2 = pool.emit(t3, 50, 60, 0.5);
    pool.end();

    expect(container.children).toHaveLength(3);
    expect(addChildSpy).toHaveBeenCalledTimes(3);
    expect(removeChildSpy).not.toHaveBeenCalled();

    expect(s0.texture).toBe(t1);
    expect(s0.position.x).toBe(10);
    expect(s0.position.y).toBe(21);
    expect(s0.scale.x).toBe(1);
    expect(s0.scale.y).toBe(1);
    expect(s0.visible).toBe(true);

    expect(s1.texture).toBe(t2);
    expect(s1.position.x).toBe(31);
    expect(s1.position.y).toBe(40);
    expect(s1.scale.x).toBe(2);
    expect(s1.scale.y).toBe(2);
    expect(s1.visible).toBe(true);

    expect(s2.visible).toBe(true);

    // Frame 2: emit only 1 sprite -> reuses s0, hides s1 and s2, zero add/remove churn
    pool.begin();
    const reused0 = pool.emit(t3, 100.2, 200.8, 3);
    pool.end();

    expect(reused0).toBe(s0);
    expect(reused0.tint).toBe(0xffffff);
    expect(reused0.texture).toBe(t3);
    expect(reused0.position.x).toBe(100);
    expect(reused0.position.y).toBe(201);
    expect(reused0.scale.x).toBe(3);
    expect(reused0.scale.y).toBe(3);
    expect(reused0.visible).toBe(true);
    expect(s1.visible).toBe(false);
    expect(s2.visible).toBe(false);
    expect(container.children).toHaveLength(3);
    expect(addChildSpy).toHaveBeenCalledTimes(3);
    expect(removeChildSpy).not.toHaveBeenCalled();

    // Frame 3: grow back to 2 sprites -> s1 becomes visible again without new allocations
    pool.begin();
    pool.emit(t1, 1, 2);
    const reused1 = pool.emit(t2, 3, 4);
    pool.end();

    expect(reused1).toBe(s1);
    expect(s1.visible).toBe(true);
    expect(s2.visible).toBe(false);
    expect(addChildSpy).toHaveBeenCalledTimes(3);

    atlas.clear();
  });

  it('destroys pooled sprites and removes them from container without destroying shared textures', () => {
    const container = new Container();
    const pool = new SpritePool(container);
    const atlas = new GpuTextureAtlas(128);
    const region = atlas.pack(16, 16, 0, 0, () => {});

    pool.begin();
    const s0 = pool.emit(region.texture, 0, 0);
    const s1 = pool.emit(Texture.WHITE, 10, 10);
    pool.end();

    expect(container.children).toHaveLength(2);

    pool.destroy();

    expect(container.children).toHaveLength(0);
    expect(s0.destroyed).toBe(true);
    expect(s1.destroyed).toBe(true);
    expect(region.texture.destroyed).toBe(false);
    expect(region.texture.source.destroyed).toBe(false);

    // Safe to destroy again
    expect(() => pool.destroy()).not.toThrow();

    atlas.clear();
  });
});
