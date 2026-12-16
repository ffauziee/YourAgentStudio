import { CanvasSource, Rectangle, Sprite, Texture, type Container } from 'pixi.js';

const GUTTER = 1;

export interface AtlasRegion {
  texture: Texture;
  dx: number;
  dy: number;
  width: number;
  height: number;
}

export interface DynamicAtlasSlot extends AtlasRegion {
  repaint(paint: (ctx: CanvasRenderingContext2D, x: number, y: number) => void): void;
  destroy(): void;
}

interface AtlasShelf {
  y: number;
  height: number;
  nextX: number;
}

interface AtlasPage {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  source: CanvasSource;
  width: number;
  height: number;
  shelves: AtlasShelf[];
  nextY: number;
  standalone: boolean;
  dirty: boolean;
}

interface DynamicSlotEntry {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  source: CanvasSource;
  texture: Texture;
  dirty: boolean;
  destroyed: boolean;
}

function createCanvasPage(width: number, height: number): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  source: CanvasSource;
} {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  const source = new CanvasSource({
    resource: canvas,
    width,
    height,
    resolution: 1,
    scaleMode: 'nearest',
  });
  return { canvas, ctx, source };
}

export class GpuTextureAtlas {
  private readonly pageSize: number;
  private readonly pages: AtlasPage[] = [];
  private readonly staticTextures: Texture[] = [];
  private readonly dynamicSlots = new Set<DynamicSlotEntry>();

  constructor(pageSize = 2048) {
    this.pageSize = Math.max(1, Math.floor(pageSize));
  }

  get pageCount(): number {
    return this.pages.length;
  }

  pack(
    width: number,
    height: number,
    dx: number,
    dy: number,
    paint: (ctx: CanvasRenderingContext2D, x: number, y: number) => void,
  ): AtlasRegion {
    const w = Math.max(1, Math.ceil(width));
    const h = Math.max(1, Math.ceil(height));

    const placement = this.allocateRect(w, h);
    const { page, x, y } = placement;
    const { ctx } = page;

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    try {
      paint(ctx, x, y);
    } finally {
      ctx.restore();
    }

    page.dirty = true;
    const texture = new Texture({
      source: page.source,
      frame: new Rectangle(x, y, w, h),
    });
    this.staticTextures.push(texture);
    return { texture, dx, dy, width: w, height: h };
  }

  allocateDynamic(width: number, height: number, dx: number, dy: number): DynamicAtlasSlot {
    const w = Math.max(1, Math.ceil(width));
    const h = Math.max(1, Math.ceil(height));
    const { canvas, ctx, source } = createCanvasPage(w, h);
    const texture = new Texture({
      source,
      frame: new Rectangle(0, 0, w, h),
    });
    const entry: DynamicSlotEntry = {
      canvas,
      ctx,
      source,
      texture,
      dirty: false,
      destroyed: false,
    };
    this.dynamicSlots.add(entry);

    return {
      texture,
      dx,
      dy,
      width: w,
      height: h,
      repaint: (paint) => {
        if (entry.destroyed) return;
        const { ctx: slotCtx } = entry;
        slotCtx.save();
        slotCtx.imageSmoothingEnabled = false;
        slotCtx.clearRect(0, 0, w, h);
        slotCtx.beginPath();
        slotCtx.rect(0, 0, w, h);
        slotCtx.clip();
        try {
          paint(slotCtx, 0, 0);
        } finally {
          slotCtx.restore();
        }
        entry.dirty = true;
      },
      destroy: () => {
        if (entry.destroyed) return;
        entry.destroyed = true;
        entry.dirty = false;
        this.dynamicSlots.delete(entry);
        entry.texture.destroy(true);
      },
    };
  }

  flush(): void {
    for (const page of this.pages) {
      if (page.dirty) {
        page.source.update();
        page.dirty = false;
      }
    }
    for (const slot of this.dynamicSlots) {
      if (slot.dirty) {
        slot.source.update();
        slot.dirty = false;
      }
    }
  }

  clear(): void {
    for (const texture of this.staticTextures) {
      texture.destroy(false);
    }
    this.staticTextures.length = 0;

    for (const page of this.pages) {
      page.source.destroy();
    }
    this.pages.length = 0;

    for (const slot of this.dynamicSlots) {
      slot.destroyed = true;
      slot.dirty = false;
      slot.texture.destroy(true);
    }
    this.dynamicSlots.clear();
  }

  private allocateRect(width: number, height: number): { page: AtlasPage; x: number; y: number } {
    if (width > this.pageSize || height > this.pageSize) {
      const page = this.addPage(width, height, true);
      page.shelves.push({ y: 0, height, nextX: width + GUTTER });
      page.nextY = height + GUTTER;
      return { page, x: 0, y: 0 };
    }

    for (const page of this.pages) {
      if (page.standalone) continue;
      const placed = this.tryPlaceOnPage(page, width, height);
      if (placed) return { page, x: placed.x, y: placed.y };
    }

    const page = this.addPage(this.pageSize, this.pageSize, false);
    const placed = this.tryPlaceOnPage(page, width, height)!;
    return { page, x: placed.x, y: placed.y };
  }

  private tryPlaceOnPage(page: AtlasPage, width: number, height: number): { x: number; y: number } | null {
    // Prefer the tightest-fitting sealed shelf that has horizontal room.
    let bestShelf: AtlasShelf | null = null;
    const lastIndex = page.shelves.length - 1;
    for (let i = 0; i < lastIndex; i += 1) {
      const shelf = page.shelves[i]!;
      if (height <= shelf.height && shelf.nextX + width <= page.width) {
        if (!bestShelf || shelf.height < bestShelf.height) {
          bestShelf = shelf;
        }
      }
    }
    if (bestShelf) {
      const x = bestShelf.nextX;
      bestShelf.nextX += width + GUTTER;
      return { x, y: bestShelf.y };
    }

    // Check the active (last) shelf, which can still grow vertically if space permits.
    if (lastIndex >= 0) {
      const active = page.shelves[lastIndex]!;
      if (active.nextX + width <= page.width && active.y + height <= page.height) {
        const x = active.nextX;
        active.nextX += width + GUTTER;
        if (height > active.height) {
          active.height = height;
          page.nextY = active.y + active.height + GUTTER;
        }
        return { x, y: active.y };
      }
    }

    // Open a new shelf below existing shelves if vertical space permits.
    if (page.nextY + height <= page.height && width <= page.width) {
      const y = page.nextY;
      page.shelves.push({ y, height, nextX: width + GUTTER });
      page.nextY = y + height + GUTTER;
      return { x: 0, y };
    }

    return null;
  }

  private addPage(width: number, height: number, standalone: boolean): AtlasPage {
    const { canvas, ctx, source } = createCanvasPage(width, height);
    const page: AtlasPage = {
      canvas,
      ctx,
      source,
      width,
      height,
      shelves: [],
      nextY: 0,
      standalone,
      dirty: false,
    };
    this.pages.push(page);
    return page;
  }
}

export class SpritePool {
  private readonly pool: Sprite[] = [];
  private cursor = 0;

  constructor(private readonly container: Container) {}

  begin(): void {
    this.cursor = 0;
  }

  emit(texture: Texture, x: number, y: number, scale = 1, tint = 0xffffff): Sprite {
    let sprite = this.pool[this.cursor];
    if (!sprite) {
      sprite = new Sprite(texture);
      this.pool.push(sprite);
      this.container.addChild(sprite);
    } else if (sprite.texture !== texture) {
      sprite.texture = texture;
    }
    sprite.position.set(Math.round(x), Math.round(y));
    sprite.scale.set(scale);
    if (sprite.tint !== tint) sprite.tint = tint;
    sprite.visible = true;
    this.cursor += 1;
    return sprite;
  }

  end(): void {
    for (let i = this.cursor; i < this.pool.length; i += 1) {
      this.pool[i]!.visible = false;
    }
  }

  destroy(): void {
    for (const sprite of this.pool) {
      if (sprite.parent === this.container) {
        this.container.removeChild(sprite);
      }
      sprite.destroy();
    }
    this.pool.length = 0;
    this.cursor = 0;
  }
}
