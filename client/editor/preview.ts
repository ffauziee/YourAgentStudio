import { furnitureDimensions, PARTITION_CATALOG } from '../../shared/furnitureCatalog.ts';
import { CORRIDOR, DOOR } from '../../shared/layoutGrid.ts';
import type { LayoutIssue, LayoutValidation } from '../../shared/layoutValidator.ts';
import { FLOOR_LEFT, FLOOR_TOP, type Floorplan, type FurnitureKind, type StudioLayout } from '../../shared/layoutSchema.ts';
import { drawInDepthOrder, type DrawItem, type Footprint } from '../renderer/depthOrder.ts';
import { drawFurniture, drawPartition, drawWorkstationChair } from '../renderer/furnitureRenderer.ts';
import { createRoomIso, simTileToLocal, type IsoPoint } from '../renderer/isometric.ts';
import { drawRoomArchitecture } from '../renderer/roomArchitecture.ts';
import { DIORAMA_CANVAS_H, DIORAMA_CANVAS_W, RENDER_SCALE, ROOM_LOCAL_COLS, ROOM_LOCAL_ROWS } from '../renderer/roomLayout.ts';
import { drawFrontCutawayRim, ISO_PALETTES } from '../renderer/spriteAtlas.ts';
import type { ProjectTheme } from '../simulation/seed.ts';
import { footprints, isPartition, type Placement } from './layoutEditor.ts';

export const iso = createRoomIso();
const origin = { col: FLOOR_LEFT, row: FLOOR_TOP };

function layer(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas.getContext('2d')!;
}

// Rasterize each distinct sprite once. Its alpha mask doubles as a precise hit
// target, even above its footprint or behind a transparent corner of another item.
function makeSprite(theme: ProjectTheme, item: Placement, chair: boolean) {
  const ctx = layer(192 * RENDER_SCALE, 144 * RENDER_SCALE);
  const anchor = { x: 96 * RENDER_SCALE, y: 80 * RENDER_SCALE };
  ctx.translate(anchor.x - iso.originX, anchor.y - iso.originY);
  if (isPartition(item)) {
    drawPartition(ctx, iso, { ...item, ...origin, ...PARTITION_CATALOG[item.kind] }, theme);
  } else if (chair) {
    drawWorkstationChair(ctx, iso, origin, theme.desks[item.deskIndex ?? 0]!.chairHex, undefined, item.facing);
  } else {
    const { width, height } = furnitureDimensions(item.kind, item.facing);
    drawFurniture(ctx, iso, { ...item, ...origin, width, height }, { theme });
  }

  const { width, height } = ctx.canvas;
  const mask = ctx.getImageData(0, 0, width, height).data;
  let left = width, top = height, right = 0, bottom = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!mask[(y * width + x) * 4 + 3]) continue;
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x);
      bottom = Math.max(bottom, y);
    }
  }
  const cropped = layer(right - left + 1, bottom - top + 1);
  cropped.drawImage(ctx.canvas, -left, -top);
  return {
    canvas: cropped.canvas, dx: left - anchor.x, dy: top - anchor.y,
    contains(x: number, y: number) {
      return x >= 0 && y >= 0 && x < cropped.canvas.width && y < cropped.canvas.height &&
        mask[((top + y) * width + left + x) * 4 + 3] > 0;
    },
  };
}

function path(ctx: CanvasRenderingContext2D, { col, row, width, height }: Footprint) {
  const { dc, dr } = simTileToLocal(col, row);
  const points = [iso.pt(dc, dr), iso.pt(dc + width, dr),
    iso.pt(dc + width, dr + height), iso.pt(dc, dr + height)];
  ctx.beginPath();
  for (const pt of points) ctx.lineTo(pt.x, pt.y);
  ctx.closePath();
}

function grid(ctx: CanvasRenderingContext2D) {
  ctx.beginPath();
  for (let c = 0; c <= ROOM_LOCAL_COLS; c++) {
    const a = iso.pt(c, 0), b = iso.pt(c, ROOM_LOCAL_ROWS);
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
  }
  for (let r = 0; r <= ROOM_LOCAL_ROWS; r++) {
    const a = iso.pt(0, r), b = iso.pt(ROOM_LOCAL_COLS, r);
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
  }
  ctx.strokeStyle = 'rgba(155,221,255,0.25)';
  ctx.lineWidth = RENDER_SCALE;
  ctx.stroke();
}

interface Overlay {
  validation: LayoutValidation;
  walkable: boolean;
  focus?: LayoutIssue;
}

function guides(ctx: CanvasRenderingContext2D, { validation, walkable }: Overlay) {
  ctx.save();
  if (walkable) {
    ctx.fillStyle = '#50f59250';
    for (const tile of validation.reachable) {
      path(ctx, { ...tile, width: 1, height: 1 });
      ctx.fill();
    }
  }
  ctx.strokeStyle = '#7dd3fc';
  ctx.fillStyle = '#38bdf827';
  ctx.lineWidth = RENDER_SCALE;
  ctx.setLineDash([4 * RENDER_SCALE, 3 * RENDER_SCALE]);
  for (const zone of [CORRIDOR, DOOR]) {
    path(ctx, zone);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

function markProblems(ctx: CanvasRenderingContext2D, { validation, focus }: Overlay) {
  ctx.save();
  for (const issue of validation.issues) {
    const color = issue.severity === 'error' ? '#ff626e' : '#ff9f43';
    ctx.fillStyle = color + '65';
    ctx.strokeStyle = color;
    for (const tile of issue.tiles) {
      path(ctx, { ...tile, width: 1, height: 1 });
      ctx.fill();
      ctx.stroke();
    }
    const tile = issue.tiles[0];
    if (!tile) continue;
    const { dc, dr } = simTileToLocal(tile.col, tile.row);
    const { x, y } = iso.pt(dc + 0.5, dr + 0.5);
    const s = RENDER_SCALE;
    ctx.fillStyle = focus === issue ? '#fff' : '#121021';
    ctx.fillRect(x - 6 * s, y - 15 * s, 13 * s, 15 * s);
    ctx.fillStyle = color;
    ctx.fillRect(x - 5 * s, y - 14 * s, 11 * s, 13 * s);
    ctx.fillStyle = '#121021';
    ctx.fillRect(x - s, y - 12 * s, 3 * s, 6 * s);
    ctx.fillRect(x - s, y - 5 * s, 3 * s, 2 * s);
  }
  ctx.restore();
}

export function createPreview(plan: Floorplan, theme: ProjectTheme, carpets: boolean) {
  const background = layer(DIORAMA_CANVAS_W, DIORAMA_CANVAS_H);
  drawRoomArchitecture(background, iso, theme, 'morning', plan, carpets);
  const sprites = new Map<string, ReturnType<typeof makeSprite>>();
  const thumbnails = new Map<FurnitureKind, string>();
  let hits: Array<(point: IsoPoint) => Placement | undefined> = [];

  function sprite(item: Placement, chair = false) {
    const key = isPartition(item) ? item.kind : [item.kind, item.facing, item.deskIndex, chair].join('/');
    if (!sprites.has(key)) sprites.set(key, makeSprite(theme, item, chair));
    return sprites.get(key)!;
  }

  function thumbnail(kind: FurnitureKind) {
    if (!thumbnails.has(kind)) {
      const base = sprite({ ...origin, kind, id: '' });
      const ctx = layer(100, 54);
      const scale = Math.min(2.5 / RENDER_SCALE, 96 / base.canvas.width, 50 / base.canvas.height);
      ctx.imageSmoothingEnabled = false;
      ctx.translate(50, 27);
      ctx.scale(scale, scale);
      ctx.drawImage(base.canvas, -base.canvas.width / 2, -base.canvas.height / 2);
      thumbnails.set(kind, ctx.canvas.toDataURL());
    }
    return thumbnails.get(kind)!;
  }

  function render(ctx: CanvasRenderingContext2D, draft: StudioLayout, showGrid: boolean,
    selected: Placement | undefined, ghost: Placement | null, invalid: boolean, overlay: Overlay) {
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.drawImage(background.canvas, 0, 0);
    if (showGrid) grid(ctx);
    guides(ctx, overlay);
    hits = [];
    const queue: DrawItem[] = [];
    const highlight = ghost ?? selected;
    const color = ghost && invalid ? '#ff626e' : !ghost && overlay.focus ? '#ff9f43' : '#4ade80';
    if (highlight) for (const part of footprints(highlight)) {
      path(ctx, part);
      ctx.fillStyle = color + '88';
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.stroke();
    }

    function paint(item: Placement, bounds: Footprint, index: number, preview: boolean) {
      const stamp = sprite(item, index === 1);
      const point = iso.pt(bounds.col - FLOOR_LEFT, bounds.row - FLOOR_TOP);
      const x = point.x + stamp.dx, y = point.y + stamp.dy;
      ctx.save();
      if (preview || (!ghost && selected?.id === item.id)) {
        ctx.shadowBlur = 4;
        ctx.shadowColor = color;
      }
      if (preview) ctx.globalAlpha = 0.78;
      else if (ghost?.id === item.id) ctx.globalAlpha = 0.24;
      ctx.drawImage(stamp.canvas, x, y);
      ctx.restore();
      if (!preview) hits.push(p => stamp.contains(Math.floor(p.x) - x, Math.floor(p.y) - y) ? item : undefined);
    }
    for (const item of [...draft.furniture, ...draft.partitions]) {
      if (item.kind === 'whiteboard') continue;
      footprints(item).forEach((bounds, index) => {
        queue.push({ bounds, draw: () => paint(item, bounds, index, false) });
      });
    }
    drawInDepthOrder(queue);
    drawFrontCutawayRim(ctx, iso, ISO_PALETTES[theme.palette.name], ROOM_LOCAL_COLS, ROOM_LOCAL_ROWS);
    markProblems(ctx, overlay);
    if (ghost) footprints(ghost).forEach((bounds, index) => paint(ghost, bounds, index, true));
  }

  function pick(point: IsoPoint) {
    for (let i = hits.length - 1; i >= 0; i--) {
      const item = hits[i](point);
      if (item) return item;
    }
  }

  return { render, pick, thumbnail };
}
