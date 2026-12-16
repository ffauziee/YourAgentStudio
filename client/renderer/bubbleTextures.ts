import { CanvasSource, Rectangle, Texture } from 'pixi.js';
import type { Provider } from '../../shared/protocol.ts';
import { drawBubbleIso } from './assets/bubble.ts';
import { pxOval } from './pixelArt.ts';
import { RENDER_SCALE } from './roomLayout.ts';

const CELL_W = 24 * RENDER_SCALE;
const CELL_H = 16 * RENDER_SCALE;
const COLUMNS = 8;
const ROWS = 8;
const CELLS_PER_PAGE = COLUMNS * ROWS;

// Bubble geometry in drawBubbleIso spans x in [-5*s, +6*s) and y in [-(30+beat)*s, -(21+beat)*s).
// Placing the virtual foot anchor at (12*s, 34*s) centers every bubble variant inside the 24*s x 16*s cell.
const BUBBLE_ANCHOR_X = 12 * RENDER_SCALE;
const BUBBLE_ANCHOR_Y = 34 * RENDER_SCALE;

// Selection/hover oval has max rx = 9*s (width 37px) and ry = 4*s (height 17px),
// centered at (localX, localY - RENDER_SCALE).
const RING_CENTER_X = 12 * RENDER_SCALE;
const RING_CENTER_Y = 8 * RENDER_SCALE;

const STATIC_ICON_BUBBLE_KINDS = new Set([
  'wait',
  'failure',
  'success',
  'pet',
  'coffee',
  'water',
  'eat',
  'sleep',
  'jump',
  'print',
  'book',
  'box',
  'lava',
  'qa',
]);

export interface OverlaySpriteDraw {
  texture: Texture;
  dx: number;
  dy: number;
}

interface OverlayAtlasPage {
  ctx: CanvasRenderingContext2D;
  source: CanvasSource;
  dirty: boolean;
}

export function ringTint(provider: Provider | 'pet'): number {
  return provider === 'codex' ? 0x2dd4bf : provider === 'antigravity' ? 0xa78bfa : 0xfbbf24;
}

/** Shared GPU texture atlas for animated status bubbles and selection/hover rings. */
export class OverlaySpriteTextures {
  private readonly pages: OverlayAtlasPage[] = [];
  private readonly entries = new Map<string, OverlaySpriteDraw>();

  getBubbleSprite(kind: string, tick: number): OverlaySpriteDraw {
    const beat = Math.floor(tick / 260) % 2;
    const key = STATIC_ICON_BUBBLE_KINDS.has(kind)
      ? `bubble:${kind}:${beat}`
      : `bubble:dots:${beat}:${(Math.floor(tick / 300) % 3) + 1}`;
    const existing = this.entries.get(key);
    if (existing) {
      return existing;
    }
    return this.allocate(
      key,
      -BUBBLE_ANCHOR_X,
      -BUBBLE_ANCHOR_Y,
      (ctx, cellX, cellY) => {
        drawBubbleIso(ctx, cellX + BUBBLE_ANCHOR_X, cellY + BUBBLE_ANCHOR_Y, kind, tick);
      },
    );
  }

  // Keep the translucent fill white when tinting a provider's outline.
  getRingLayer(layer: 'fill' | 'selected' | 'hover'): OverlaySpriteDraw {
    const key = `ring:${layer}`;
    const existing = this.entries.get(key);
    if (existing) return existing;
    return this.allocate(key, -RING_CENTER_X, -RING_CENTER_Y - RENDER_SCALE, (ctx, x, y) => {
      pxOval(ctx, x + RING_CENTER_X, y + RING_CENTER_Y, layer === 'hover' ? 8 : 9, 4,
        layer === 'fill' ? 'rgba(255,255,255,0.12)' : null, layer === 'fill' ? null : '#ffffff');
    });
  }

  flush(): void {
    for (const page of this.pages) {
      if (page.dirty) {
        page.source.update();
        page.dirty = false;
      }
    }
  }

  clear(): void {
    for (const entry of this.entries.values()) {
      entry.texture.destroy(false);
    }
    for (const page of this.pages) {
      page.source.destroy();
    }
    this.entries.clear();
    this.pages.length = 0;
  }

  private allocate(
    key: string,
    dx: number,
    dy: number,
    paint: (ctx: CanvasRenderingContext2D, cellX: number, cellY: number) => void,
  ): OverlaySpriteDraw {
    const index = this.entries.size % CELLS_PER_PAGE;
    if (index === 0) {
      const canvas = document.createElement('canvas');
      canvas.width = COLUMNS * CELL_W;
      canvas.height = ROWS * CELL_H;
      const ctx = canvas.getContext('2d')!;
      const source = new CanvasSource({
        resource: canvas,
        scaleMode: 'nearest',
        resolution: 1,
        autoGenerateMipmaps: false,
      });
      this.pages.push({ ctx, source, dirty: false });
    }
    const page = this.pages[this.pages.length - 1]!;
    const cellX = (index % COLUMNS) * CELL_W;
    const cellY = Math.floor(index / COLUMNS) * CELL_H;
    page.ctx.save();
    page.ctx.beginPath();
    page.ctx.rect(cellX, cellY, CELL_W, CELL_H);
    page.ctx.clip();
    paint(page.ctx, cellX, cellY);
    page.ctx.restore();
    page.dirty = true;
    const texture = new Texture({
      source: page.source,
      frame: new Rectangle(cellX, cellY, CELL_W, CELL_H),
    });
    const draw: OverlaySpriteDraw = { texture, dx, dy };
    this.entries.set(key, draw);
    return draw;
  }
}
