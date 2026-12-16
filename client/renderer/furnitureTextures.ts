import type { Texture } from 'pixi.js';
import { FURNITURE_CATALOG, type FurnitureFacing } from '../../shared/furnitureCatalog.ts';
import {
  FLOOR_LEFT,
  FLOOR_TOP,
  type FurnitureRect,
  type RoomPartition,
  type TileCoord,
} from '../../shared/layoutSchema.ts';
import type { ProjectTheme } from '../simulation/seed.ts';
import type { QaLedState } from '../simulation/studioSim.ts';
import { drawBlueSwivelChairBack, drawBlueSwivelChairSeat } from './assets/blueSwivelChair.ts';
import { cafeSitterPoint, drawCafeChair } from './assets/cafe.ts';
import { drawIsoCatTree } from './assets/catTree.ts';
import { drawIsoChairBack, drawIsoChairSeat } from './assets/chair.ts';
import { computerCursorVisible } from './assets/computer.ts';
import { drawCoralSwivelChairBack, drawCoralSwivelChairSeat } from './assets/coralSwivelChair.ts';
import { drawIsoPetBedBase, drawIsoPetBedFrontRim } from './assets/petBed.ts';
import { drawFurniture, drawPartition } from './furnitureRenderer.ts';
import {
  GpuTextureAtlas,
  type AtlasRegion,
  type DynamicAtlasSlot,
} from './gpuAtlas.ts';
import { createRotatedIso, simTileToLocal, type IsoPoint, type IsoProjection } from './isometric.ts';
import { RENDER_SCALE } from './roomLayout.ts';

export type SpriteEmitter = (texture: Texture, x: number, y: number, scale?: number) => void;

type FurnitureStyle = Parameters<typeof drawFurniture>[3];
const PROP_FRAME_MS = 180;
const CURSOR_FRAME_MS = 420;
const LAPTOP_FRAME_MS = 450;
const QA_BEAT_FRAME_MS = 240;
const QA_SWEEP_FRAME_MS = 160;
const PLANT_FRAME_MS = 220;
const PLANT_PHASES = 6;
const PLANT_PHASE_TICK_STEP = 1047;
const CANONICAL_PLANT_TILE: TileCoord = { col: FLOOR_LEFT, row: FLOOR_TOP };

interface TextureStamp {
  context: CanvasRenderingContext2D;
  dx: number;
  dy: number;
}

interface AnimatedStamp extends TextureStamp {
  frameKey: string;
}

interface DynamicGpuEntry {
  slot: DynamicAtlasSlot;
  frameKey: string;
}

export class FurnitureTextures {
  private readonly stamps = new Map<string, TextureStamp>();
  private animated = new WeakMap<ProjectTheme, Map<string, AnimatedStamp>>();
  private readonly gpuAtlas = new GpuTextureAtlas();
  private readonly gpuStamps = new Map<string, AtlasRegion>();
  private gpuAnimated = new WeakMap<ProjectTheme, Map<string, DynamicGpuEntry>>();
  // All rooms use the same layout and animation clock. These appliances have no theme inputs.
  private readonly sharedAppliances = new Map<string, DynamicGpuEntry>();
  private trimScratch: { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null = null;

  constructor(private readonly iso: IsoProjection) {}

  animationKey(tick: number, qa: QaLedState, eating: boolean, playing: boolean): string {
    const cursor = Math.floor(tick / CURSOR_FRAME_MS);
    const qaRightCursor = qa === 'neutral' ? 0 : Math.floor((tick + CURSOR_FRAME_MS / 2) / CURSOR_FRAME_MS);
    const laptop = Math.floor(tick / LAPTOP_FRAME_MS);
    const qaBeat = Math.floor(tick / QA_BEAT_FRAME_MS);
    const qaSweep = qa === 'running' ? Math.floor(tick / QA_SWEEP_FRAME_MS) : 0;
    const plant = Math.floor(tick / PLANT_FRAME_MS);
    const prop = Math.floor(tick / PROP_FRAME_MS);
    return `${qa}:${Number(eating)}:${Number(playing)}:${cursor}:${qaRightCursor}:${laptop}:${qaBeat}:${qaSweep}:${plant}:${prop}`;
  }

  drawItem(ctx: CanvasRenderingContext2D, item: FurnitureRect, style: FurnitureStyle): void {
    if (item.kind === 'whiteboard') {
      return;
    }
    // A visible pet or seated developer also registers a hit target every frame.
    // Keep those callbacks in the furniture's draw order and out of the cached texture.
    if (style.drawPet || style.drawSitter) {
      drawFurniture(ctx, this.iso, item, style);
      return;
    }
    if (this.isPlant(item.kind)) {
      this.drawPlant(ctx, item, style);
      return;
    }
    const variant = this.stillVariant(item, style);
    if (variant === undefined) {
      this.drawAnimated(ctx, item, style);
      return;
    }
    const key = `${item.kind}:${item.width}:${item.height}:${item.facing ?? 'south'}:${variant}`;
    this.draw(ctx, key, item, item.width, item.height, texture => drawFurniture(texture, this.iso, item, style));
  }

  private isPlant(kind: FurnitureRect['kind']): boolean {
    return kind === 'potted_tree' || kind === 'bonsai' || kind === 'cactus' || kind === 'plant';
  }

  private drawPlant(ctx: CanvasRenderingContext2D, item: FurnitureRect, style: FurnitureStyle): void {
    const tick = style.tick ?? 0;
    const offset = ((item.col * 3 + item.row * 5) % PLANT_PHASES + PLANT_PHASES) % PLANT_PHASES;
    const phase = (Math.floor(tick / PLANT_FRAME_MS) + offset) % PLANT_PHASES;
    const key = `${item.kind}:${item.width}:${item.height}:${item.facing ?? 'south'}:phase${phase}`;
    const targetAnchor = this.anchor(item);
    let stamp = this.stamps.get(key);
    if (!stamp) {
      const canonicalItem: FurnitureRect = {
        ...item,
        col: CANONICAL_PLANT_TILE.col,
        row: CANONICAL_PLANT_TILE.row,
      };
      const canonicalTick = 1 + phase * PLANT_PHASE_TICK_STEP;
      stamp = this.createStamp(this.anchor(CANONICAL_PLANT_TILE), item.width, item.height);
      drawFurniture(stamp.context, this.iso, canonicalItem, { ...style, tick: canonicalTick });
      this.stamps.set(key, stamp);
    }
    this.blit(ctx, stamp, targetAnchor);
  }

  private stillVariant(item: FurnitureRect, style: FurnitureStyle): string | undefined {
    const tick = style.tick ?? 0;
    const qa = style.qa ?? 'neutral';
    switch (item.kind) {
      case 'desk': {
        const decor = style.theme.desks[item.deskIndex ?? 0] ?? style.theme.desks[0]!;
        const phase = style.deskActive ? Number(computerCursorVisible(tick)) : 'idle';
        return `${decor.monitorStyle}:${phase}`;
      }
      case 'planning_table':
        return String(Math.floor(tick / LAPTOP_FRAME_MS) % 2);
      case 'server_rack': {
        const phase = qa === 'running'
          ? Math.floor(tick / QA_SWEEP_FRAME_MS) % 5
          : Math.floor(tick / QA_BEAT_FRAME_MS) % 2;
        return `${qa}:${phase}`;
      }
      case 'qa_bench': {
        const leftCursor = Number(computerCursorVisible(tick));
        if (qa === 'neutral') {
          return `neutral:${leftCursor}`;
        }
        const rightCursor = Number(computerCursorVisible(tick + CURSOR_FRAME_MS / 2));
        if (qa === 'running') {
          const progress = Math.floor(tick / PROP_FRAME_MS) % 9;
          return `running:${progress}:${leftCursor}:${rightCursor}`;
        }
        return `active:${leftCursor}:${rightCursor}`;
      }
      case 'qa_led_pillar':
        return qa === 'running' || qa === 'fail'
          ? `${qa}:${Math.floor(tick / QA_BEAT_FRAME_MS) % 2}`
          : qa;
      case 'couch':
        return style.theme.palette.name;
      case 'coral_chair':
        return item.facing ?? 'south';
      case 'blue_sofa':
      case 'blue_swivel_chair':
      case 'cafe_chair':
      case 'cafe_table':
      case 'coffee_table':
      case 'bookshelf':
      case 'binder_cabinet':
      case 'wood_cabinet':
      case 'display_cabinet':
      case 'boxes':
      case 'extinguisher':
      case 'pet_bed':
      case 'cat_tree':
        return 'static';
      case 'pet_bowls':
        return style.eating ? undefined : 'idle';
      case 'pet_toys':
        return style.playing ? undefined : 'idle';
    }
  }

  drawDivider(ctx: CanvasRenderingContext2D, item: RoomPartition, theme: ProjectTheme): void {
    const key = `partition:${item.width}:${item.length}:${item.height}:${item.glass}:${theme.palette.name}`;
    this.draw(ctx, key, item, item.width, item.length, texture => drawPartition(texture, this.iso, item, theme));
  }

  drawChair(ctx: CanvasRenderingContext2D, tile: TileCoord, color: number,
    drawSitter: (point: IsoPoint) => void, facing?: FurnitureFacing): void {
    const { dc, dr } = simTileToLocal(tile.col, tile.row);
    const dir = facing ?? 'south';
    const rIso = createRotatedIso(this.iso, dc, dr, 1, 1, facing);
    const drawSeat = () =>
      this.draw(ctx, `chairSeat:${color}:${dir}`, tile, 1, 1,
        texture => drawIsoChairSeat(texture, rIso, dc + 0.05, dr + 0.05, color));
    const drawBack = () =>
      this.draw(ctx, `chairBack:${color}:${dir}`, tile, 1, 1,
        texture => drawIsoChairBack(texture, rIso, dc + 0.05, dr + 0.05, color));

    if (rIso.frontFaceHidden) {
      drawBack();
      drawSeat();
      drawSitter(this.iso.pt(dc + 0.5, dr + 0.5, 4));
    } else {
      drawSeat();
      drawSitter(this.iso.pt(dc + 0.5, dr + 0.5, 4));
      drawBack();
    }
  }

  private draw(ctx: CanvasRenderingContext2D, key: string, tile: TileCoord, width: number, depth: number,
    paint: (texture: CanvasRenderingContext2D) => void): void {
    const anchor = this.anchor(tile);
    let stamp = this.stamps.get(key);
    if (!stamp) {
      stamp = this.createStamp(anchor, width, depth);
      paint(stamp.context);
      this.stamps.set(key, stamp);
    }
    this.blit(ctx, stamp, anchor);
  }

  private drawAnimated(ctx: CanvasRenderingContext2D, item: FurnitureRect, style: FurnitureStyle) {
    let byItem = this.animated.get(style.theme);
    if (!byItem) {
      byItem = new Map();
      this.animated.set(style.theme, byItem);
    }
    const anchor = this.anchor(item);
    let stamp = byItem.get(item.id);
    if (!stamp) {
      stamp = { ...this.createStamp(anchor, item.width, item.height), frameKey: '' };
      byItem.set(item.id, stamp);
    }
    // Ambient effects reuse one buffer per prop. State changes from monitoring
    // and pet interactions are reflected immediately.
    const frameKey = `${Math.floor((style.tick ?? 0) / PROP_FRAME_MS)}:${style.qa ?? 'neutral'}:${Number(Boolean(style.eating))}:${Number(Boolean(style.playing))}`;
    if (stamp.frameKey !== frameKey) {
      const { context, dx, dy } = stamp;
      context.clearRect(anchor.x + dx, anchor.y + dy, context.canvas.width, context.canvas.height);
      drawFurniture(context, this.iso, item, style);
      stamp.frameKey = frameKey;
    }
    this.blit(ctx, stamp, anchor);
  }

  private createStamp(anchor: IsoPoint, width: number, depth: number): TextureStamp {
    const bounds = this.stampBounds(width, depth);
    const canvas = document.createElement('canvas');
    canvas.width = bounds.width;
    canvas.height = bounds.height;
    const context = canvas.getContext('2d')!;
    context.translate(-anchor.x - bounds.dx, -anchor.y - bounds.dy);
    return { context, dx: bounds.dx, dy: bounds.dy };
  }

  private stampBounds(width: number, depth: number): { dx: number; dy: number; width: number; height: number } {
    // Leave room for height, shadows and props that overhang the footprint.
    const pad = 16 * RENDER_SCALE;
    const dx = -Math.ceil(depth * this.iso.tw / 2) - pad;
    const dy = -64 * RENDER_SCALE;
    const widthPx = Math.ceil(width * this.iso.tw / 2) + pad - dx;
    const heightPx = Math.ceil((width + depth) * this.iso.th / 2) + pad - dy;
    return { dx, dy, width: widthPx, height: heightPx };
  }

  emitItem(emit: SpriteEmitter, item: FurnitureRect, style: FurnitureStyle): void {
    if (item.kind === 'whiteboard') {
      return;
    }
    if (item.kind === 'cafe_chair') {
      // The stool has no backrest. Only the sitter changes with facing.
      const { dc, dr } = simTileToLocal(item.col, item.row);
      this.emitStatic(emit, 'cafe_chair', item, item.width, item.height,
        ctx => drawCafeChair(ctx, this.iso, dc, dr));
      style.drawSitter?.(cafeSitterPoint(this.iso, dc, dr));
      return;
    }
    if (item.kind === 'coral_chair' && style.drawSitter) {
      const { dc, dr } = simTileToLocal(item.col, item.row);
      const facing = item.facing ?? 'south';
      const seatPt = this.iso.pt(dc + 0.5, dr + 0.5, 4);
      const emitBack = () =>
        this.emitStatic(emit, `coralChairBack:${facing}`, item, item.width, item.height,
          ctx => drawCoralSwivelChairBack(ctx, this.iso, dc + 0.05, dr + 0.05, facing));
      const emitSeat = () =>
        this.emitStatic(emit, `coralChairSeat:${facing}`, item, item.width, item.height,
          ctx => drawCoralSwivelChairSeat(ctx, this.iso, dc + 0.05, dr + 0.05, facing));
      if (facing === 'south' || facing === 'east') {
        emitBack();
        emitSeat();
        style.drawSitter(seatPt);
      } else {
        emitSeat();
        style.drawSitter(seatPt);
        emitBack();
      }
      return;
    }
    if (item.kind === 'blue_swivel_chair' && style.drawSitter) {
      const { dc, dr } = simTileToLocal(item.col, item.row);
      const facing = item.facing ?? 'south';
      const base = FURNITURE_CATALOG.blue_swivel_chair;
      const rIso = createRotatedIso(this.iso, dc, dr, base.width, base.height, item.facing);
      const seatPt = this.iso.pt(dc + 0.5, dr + 0.5, 5);
      const emitBack = () =>
        this.emitStatic(emit, `blueChairBack:${facing}`, item, item.width, item.height,
          ctx => drawBlueSwivelChairBack(ctx, rIso, dc, dr));
      const emitSeat = () =>
        this.emitStatic(emit, `blueChairSeat:${facing}`, item, item.width, item.height,
          ctx => drawBlueSwivelChairSeat(ctx, rIso, dc, dr));
      if (rIso.frontFaceHidden) {
        emitBack();
        emitSeat();
        style.drawSitter(seatPt);
      } else {
        emitSeat();
        style.drawSitter(seatPt);
        emitBack();
      }
      return;
    }
    if (item.kind === 'cat_tree' && style.drawPet) {
      const { dc, dr } = simTileToLocal(item.col, item.row);
      const tick = style.tick ?? 0;
      const facing = item.facing ?? 'south';
      const base = FURNITURE_CATALOG.cat_tree;
      const rIso = createRotatedIso(this.iso, dc, dr, base.width, base.height, item.facing);
      const swing = tick > 0 ? Math.round(Math.sin(tick / 220) * 2 * RENDER_SCALE) : 0;
      const key = `catTree:${item.width}:${item.height}:${facing}:swing${swing}`;
      this.emitStatic(emit, key, item, item.width, item.height,
        ctx => drawIsoCatTree(ctx, rIso, dc, dr, tick, true));
      style.drawPet(rIso.pt(dc + 0.85, dr + 0.55, 19));
      return;
    }
    if (item.kind === 'pet_bed' && style.drawPet) {
      const { dc, dr } = simTileToLocal(item.col, item.row);
      const tick = style.tick ?? 0;
      const facing = item.facing ?? 'south';
      const base = FURNITURE_CATALOG.pet_bed;
      const rIso = createRotatedIso(this.iso, dc, dr, base.width, base.height, item.facing);
      const plushPulse = tick > 0 && Math.sin(tick / 900) > 0.3;
      const baseVariant = tick <= 0 ? 'idle' : plushPulse ? 'nap1' : 'nap0';
      const baseKey = `petBedBase:${item.width}:${item.height}:${facing}:${baseVariant}`;
      this.emitStatic(emit, baseKey, item, item.width, item.height,
        ctx => drawIsoPetBedBase(ctx, rIso, dc, dr, tick, true));
      style.drawPet(rIso.pt(dc + 0.85, dr + 0.5, 2.5));
      if (tick > 0) {
        const rimFrameKey = `${Math.floor(tick / PROP_FRAME_MS)}:${item.col}:${item.row}:${facing}`;
        this.emitAnimatedSlot(emit, style.theme, `${item.id}:pet_bed_rim`, rimFrameKey,
          item, item.width, item.height,
          ctx => drawIsoPetBedFrontRim(ctx, rIso, dc, dr, tick, true));
      }
      return;
    }
    if (this.isPlant(item.kind)) {
      this.emitPlant(emit, item, style);
      return;
    }
    const variant = this.stillVariant(item, style);
    if (variant === undefined) {
      if (item.kind === 'coffee_bar' || item.kind === 'drawer_desk'
        || item.kind === 'beverage_fridge' || item.kind === 'water_cooler' || item.kind === 'photocopier') {
        const frame = Math.floor((style.tick ?? 0) / PROP_FRAME_MS);
        this.emitSlot(emit, this.sharedAppliances, item.id, `${frame}:${item.col}:${item.row}:${item.facing}`,
          item, item.width, item.height, ctx => drawFurniture(ctx, this.iso, item, style));
        return;
      }
      const frameKey = `${Math.floor((style.tick ?? 0) / PROP_FRAME_MS)}:${style.qa ?? 'neutral'}:${Number(Boolean(style.eating))}:${Number(Boolean(style.playing))}:${item.col}:${item.row}:${item.facing ?? 'south'}`;
      this.emitAnimatedSlot(emit, style.theme, item.id, frameKey, item, item.width, item.height,
        ctx => drawFurniture(ctx, this.iso, item, style));
      return;
    }
    const key = `${item.kind}:${item.width}:${item.height}:${item.facing ?? 'south'}:${variant}`;
    this.emitStatic(emit, key, item, item.width, item.height,
      ctx => drawFurniture(ctx, this.iso, item, style));
  }

  emitDivider(emit: SpriteEmitter, item: RoomPartition, theme: ProjectTheme): void {
    const key = `partition:${item.width}:${item.length}:${item.height}:${item.glass}:${theme.palette.name}`;
    this.emitStatic(emit, key, item, item.width, item.length,
      ctx => drawPartition(ctx, this.iso, item, theme));
  }

  emitChair(
    emit: SpriteEmitter,
    tile: TileCoord,
    color: number,
    drawSitter: (point: IsoPoint) => void,
    facing?: FurnitureFacing,
  ): void {
    const { dc, dr } = simTileToLocal(tile.col, tile.row);
    const dir = facing ?? 'south';
    const rIso = createRotatedIso(this.iso, dc, dr, 1, 1, facing);
    const emitSeat = () =>
      this.emitStatic(emit, `chairSeat:${dir}`, tile, 1, 1,
        ctx => drawIsoChairSeat(ctx, rIso, dc + 0.05, dr + 0.05, color));
    const emitBack = () =>
      this.emitStatic(emit, `chairBack:${dir}`, tile, 1, 1,
        ctx => drawIsoChairBack(ctx, rIso, dc + 0.05, dr + 0.05, color));

    if (rIso.frontFaceHidden) {
      emitBack();
      emitSeat();
      drawSitter(this.iso.pt(dc + 0.5, dr + 0.5, 4));
    } else {
      emitSeat();
      drawSitter(this.iso.pt(dc + 0.5, dr + 0.5, 4));
      emitBack();
    }
  }

  flush(): void {
    this.gpuAtlas.flush();
  }

  private emitPlant(emit: SpriteEmitter, item: FurnitureRect, style: FurnitureStyle): void {
    const tick = style.tick ?? 0;
    const offset = ((item.col * 3 + item.row * 5) % PLANT_PHASES + PLANT_PHASES) % PLANT_PHASES;
    const phase = (Math.floor(tick / PLANT_FRAME_MS) + offset) % PLANT_PHASES;
    const key = `${item.kind}:${item.width}:${item.height}:${item.facing ?? 'south'}:phase${phase}`;
    const targetAnchor = this.anchor(item);
    let region = this.gpuStamps.get(key);
    if (!region) {
      const canonicalItem: FurnitureRect = {
        ...item,
        col: CANONICAL_PLANT_TILE.col,
        row: CANONICAL_PLANT_TILE.row,
      };
      const canonicalTick = 1 + phase * PLANT_PHASE_TICK_STEP;
      region = this.packGpuStamp(
        this.anchor(CANONICAL_PLANT_TILE),
        item.width,
        item.height,
        ctx => drawFurniture(ctx, this.iso, canonicalItem, { ...style, tick: canonicalTick }),
      );
      this.gpuStamps.set(key, region);
    }
    emit(region.texture, targetAnchor.x + region.dx, targetAnchor.y + region.dy);
  }

  private emitStatic(
    emit: SpriteEmitter,
    key: string,
    tile: TileCoord,
    width: number,
    depth: number,
    paint: (ctx: CanvasRenderingContext2D) => void,
  ): void {
    const anchor = this.anchor(tile);
    let region = this.gpuStamps.get(key);
    if (!region) {
      region = this.packGpuStamp(anchor, width, depth, paint);
      this.gpuStamps.set(key, region);
    }
    emit(region.texture, anchor.x + region.dx, anchor.y + region.dy);
  }

  private emitAnimatedSlot(
    emit: SpriteEmitter,
    theme: ProjectTheme,
    slotKey: string,
    frameKey: string,
    tile: TileCoord,
    width: number,
    depth: number,
    paint: (ctx: CanvasRenderingContext2D) => void,
  ): void {
    let byItem = this.gpuAnimated.get(theme);
    if (!byItem) {
      byItem = new Map();
      this.gpuAnimated.set(theme, byItem);
    }
    this.emitSlot(emit, byItem, slotKey, frameKey, tile, width, depth, paint);
  }

  private emitSlot(
    emit: SpriteEmitter, byItem: Map<string, DynamicGpuEntry>, slotKey: string,
    frameKey: string, tile: TileCoord, width: number, depth: number,
    paint: (ctx: CanvasRenderingContext2D) => void,
  ): void {
    const anchor = this.anchor(tile);
    let entry = byItem.get(slotKey);
    if (!entry) {
      const bounds = this.stampBounds(width, depth);
      entry = {
        slot: this.gpuAtlas.allocateDynamic(bounds.width, bounds.height, bounds.dx, bounds.dy),
        frameKey: '',
      };
      byItem.set(slotKey, entry);
    }
    if (entry.frameKey !== frameKey) {
      const { dx, dy } = entry.slot;
      entry.slot.repaint((ctx, x, y) => {
        ctx.translate(x - anchor.x - dx, y - anchor.y - dy);
        paint(ctx);
      });
      entry.frameKey = frameKey;
    }
    emit(entry.slot.texture, anchor.x + entry.slot.dx, anchor.y + entry.slot.dy);
  }

  private packGpuStamp(
    anchor: IsoPoint,
    width: number,
    depth: number,
    paint: (ctx: CanvasRenderingContext2D) => void,
  ): AtlasRegion {
    const bounds = this.stampBounds(width, depth);
    const scratch = this.getTrimScratch(bounds.width, bounds.height);
    if (scratch) {
      const { canvas, ctx } = scratch;
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, bounds.width, bounds.height);
      ctx.translate(-anchor.x - bounds.dx, -anchor.y - bounds.dy);
      paint(ctx);
      ctx.restore();

      const { data } = ctx.getImageData(0, 0, bounds.width, bounds.height);
      let minX = bounds.width;
      let minY = bounds.height;
      let maxX = -1;
      let maxY = -1;
      for (let py = 0; py < bounds.height; py += 1) {
        const rowOffset = py * bounds.width * 4;
        for (let px = 0; px < bounds.width; px += 1) {
          if (data[rowOffset + px * 4 + 3]! > 0) {
            if (px < minX) minX = px;
            if (px > maxX) maxX = px;
            if (py < minY) minY = py;
            if (py > maxY) maxY = py;
          }
        }
      }
      if (maxX >= minX && maxY >= minY) {
        const trimW = maxX - minX + 1;
        const trimH = maxY - minY + 1;
        return this.gpuAtlas.pack(
          trimW,
          trimH,
          bounds.dx + minX,
          bounds.dy + minY,
          (atlasCtx, x, y) => {
            atlasCtx.drawImage(canvas, minX, minY, trimW, trimH, x, y, trimW, trimH);
          },
        );
      }
      return this.gpuAtlas.pack(1, 1, bounds.dx, bounds.dy, () => {});
    }

    return this.gpuAtlas.pack(bounds.width, bounds.height, bounds.dx, bounds.dy, (ctx, x, y) => {
      ctx.translate(x - anchor.x - bounds.dx, y - anchor.y - bounds.dy);
      paint(ctx);
    });
  }

  private getTrimScratch(
    width: number,
    height: number,
  ): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null {
    if (typeof HTMLCanvasElement === 'undefined') {
      return null;
    }
    if (!this.trimScratch) {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx || typeof ctx.getImageData !== 'function') {
        return null;
      }
      this.trimScratch = { canvas, ctx };
      return this.trimScratch;
    }
    if (this.trimScratch.canvas.width < width) {
      this.trimScratch.canvas.width = width;
    }
    if (this.trimScratch.canvas.height < height) {
      this.trimScratch.canvas.height = height;
    }
    return this.trimScratch;
  }

  private anchor(tile: TileCoord) {
    const { dc, dr } = simTileToLocal(tile.col, tile.row);
    return this.iso.pt(dc, dr);
  }

  private blit(ctx: CanvasRenderingContext2D, stamp: TextureStamp, anchor: IsoPoint) {
    ctx.drawImage(stamp.context.canvas, anchor.x + stamp.dx, anchor.y + stamp.dy);
  }

  releaseTheme(theme: ProjectTheme): void {
    const entries = this.gpuAnimated.get(theme);
    if (!entries) return;
    for (const entry of entries.values()) entry.slot.destroy();
    this.gpuAnimated.delete(theme);
  }

  clear(): void {
    this.stamps.clear();
    this.animated = new WeakMap();
    this.gpuStamps.clear();
    this.gpuAnimated = new WeakMap();
    this.sharedAppliances.clear();
    this.gpuAtlas.clear();
    this.trimScratch = null;
  }
}
