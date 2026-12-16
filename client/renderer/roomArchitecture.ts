import { CanvasSource, Texture } from 'pixi.js';
import { FLOOR_LEFT, type Floorplan } from '../../shared/layoutSchema.ts';
import type { ProjectTheme } from '../simulation/seed.ts';
import { drawNamedCarpet, drawZoneRug } from './assets/carpet.ts';
import { drawWallDoor } from './assets/door.ts';
import { ISO_PALETTES, type IsoPaletteStyle } from './assets/palette.ts';
import { drawWallPoster } from './assets/poster.ts';
import { drawFrontCutawayRim, drawParquetFloor, drawRoomShell } from './assets/roomShell.ts';
import { drawWallSconce } from './assets/wallSconce.ts';
import { drawWallWhiteboard } from './assets/whiteboard.ts';
import { drawWallWindow } from './assets/window.ts';
import { drawWallCalendar, drawWallChartBoard, drawWallClock } from './spriteAtlas.ts';
import type { IsoProjection } from './isometric.ts';
import { pxOval, pxPoly } from './pixelArt.ts';
import type { AtmosphereTime } from './renderTypes.ts';
import { drawWindowView } from './windowView.ts';
import {
  DIORAMA_CANVAS_H,
  DIORAMA_CANVAS_W,
  DOOR_COL,
  NAMED_CARPET_BOUNDS,
  RENDER_SCALE,
  ROOM_LOCAL_COLS,
  ROOM_LOCAL_ROWS,
  ROOM_WINDOWS,
  SLAB_HEIGHT,
  WALL_HEIGHT,
  WALL_POSTERS,
  WALL_SCONCES,
  ZONE_RUG_BOUNDS,
} from './roomLayout.ts';

const WALL_CLOCK_COL = 4.5;
const WALL_CLOCK_Z = 46;
const WALL_CHART_COL = 28.4;
const WALL_CHART_Z = 32;
const WALL_CHART_FRAME_MS = 200;
const SCONCE_FRAME_MS = 400;
// Representative tick phases covering dim, neutral, peak-pulse (radius +1), and warm states.
const SCONCE_SAMPLE_TICKS = [1880, 1, 310, 100] as const;

interface CachedWallStamp {
  isoKey: string;
  bucket: number;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  x: number;
  y: number;
  texture?: Texture;
}

interface SconceFrame {
  canvas: HTMLCanvasElement;
  anchorX: number;
  anchorY: number;
  texture?: Texture;
}

interface CachedOverlayCanvas {
  canvas: HTMLCanvasElement;
  texture?: Texture;
}

let clockCache: CachedWallStamp | null = null;
let chartCache: CachedWallStamp | null = null;
const sconceCache = new Map<AtmosphereTime, SconceFrame[]>();
const windowShaftCache = new Map<string, CachedOverlayCanvas>();
const frontCutawayRimCache = new Map<string, CachedOverlayCanvas>();

function createCanvasTexture(canvas: HTMLCanvasElement): Texture {
  const source = new CanvasSource({
    resource: canvas,
    width: canvas.width,
    height: canvas.height,
    resolution: 1,
    scaleMode: 'nearest',
  });
  return new Texture({ source });
}

function createOffscreenCanvas(width: number, height: number): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  return { canvas, ctx };
}

function getIsoKey(iso: IsoProjection): string {
  return `${iso.originX}:${iso.originY}:${iso.tw}:${iso.th}`;
}

function offsetIso(iso: IsoProjection, offsetX: number, offsetY: number): IsoProjection {
  return {
    originX: iso.originX - offsetX,
    originY: iso.originY - offsetY,
    tw: iso.tw,
    th: iso.th,
    pt(c: number, r: number, z = 0) {
      const p = iso.pt(c, r, z);
      return { x: p.x - offsetX, y: p.y - offsetY };
    },
  };
}

export function clearWallOverlayCaches(): void {
  clockCache?.texture?.destroy(true);
  chartCache?.texture?.destroy(true);
  clockCache = null;
  chartCache = null;
  for (const frames of sconceCache.values()) {
    for (const frame of frames) {
      frame.texture?.destroy(true);
    }
  }
  sconceCache.clear();
  for (const entry of windowShaftCache.values()) {
    entry.texture?.destroy(true);
  }
  windowShaftCache.clear();
  for (const entry of frontCutawayRimCache.values()) {
    entry.texture?.destroy(true);
  }
  frontCutawayRimCache.clear();
}

export function wallFixturesFrameKey(timeMode: AtmosphereTime, tick: number): string {
  return `${timeMode}:${Math.floor(Date.now() / 1000)}:${Math.floor(tick / WALL_CHART_FRAME_MS)}`;
}

export function drawAnimatedWallFixtures(
  ctx: CanvasRenderingContext2D,
  iso: IsoProjection,
  timeMode: AtmosphereTime,
  tick = 0,
): void {
  drawWallClock(ctx, iso, WALL_CLOCK_COL, 'back', WALL_CLOCK_Z, tick);
  drawWallChartBoard(ctx, iso, WALL_CHART_COL, 'back', WALL_CHART_Z, tick);
  for (const [col, row] of WALL_SCONCES) {
    drawWallSconce(ctx, iso, col, row, timeMode, tick);
  }
}

function updateClockCache(iso: IsoProjection): CachedWallStamp {
  const isoKey = getIsoKey(iso);
  const secBucket = Math.floor(Date.now() / 1000);
  if (!clockCache || clockCache.isoKey !== isoKey) {
    clockCache?.texture?.destroy(true);
    const center = iso.pt(WALL_CLOCK_COL, 0, WALL_CLOCK_Z);
    const ox = 12 * RENDER_SCALE;
    const oy = 10 * RENDER_SCALE;
    const { canvas, ctx: clockCtx } = createOffscreenCanvas(24 * RENDER_SCALE, 24 * RENDER_SCALE);
    clockCache = {
      isoKey,
      bucket: -1,
      canvas,
      ctx: clockCtx,
      x: center.x - ox,
      y: center.y - oy,
    };
  }
  if (clockCache.bucket !== secBucket) {
    clockCache.ctx.clearRect(0, 0, clockCache.canvas.width, clockCache.canvas.height);
    drawWallClock(
      clockCache.ctx,
      offsetIso(iso, clockCache.x, clockCache.y),
      WALL_CLOCK_COL,
      'back',
      WALL_CLOCK_Z,
      1,
    );
    clockCache.bucket = secBucket;
    clockCache.texture?.source.update();
  }
  return clockCache;
}

function updateChartCache(iso: IsoProjection, tick: number): CachedWallStamp {
  const isoKey = getIsoKey(iso);
  const chartBucket = Math.floor(tick / WALL_CHART_FRAME_MS);
  if (!chartCache || chartCache.isoKey !== isoKey) {
    chartCache?.texture?.destroy(true);
    const corners = [
      iso.pt(WALL_CHART_COL, 0, WALL_CHART_Z - 0.7),
      iso.pt(WALL_CHART_COL + 2.5, 0, WALL_CHART_Z - 0.7),
      iso.pt(WALL_CHART_COL + 2.5, 0, WALL_CHART_Z + 13.5),
      iso.pt(WALL_CHART_COL, 0, WALL_CHART_Z + 13.5),
    ];
    const pad = 4 * RENDER_SCALE;
    const minX = Math.min(...corners.map((p) => p.x)) - pad;
    const maxX = Math.max(...corners.map((p) => p.x)) + pad;
    const minY = Math.min(...corners.map((p) => p.y)) - pad;
    const maxY = Math.max(...corners.map((p) => p.y)) + pad;
    const { canvas, ctx: chartCtx } = createOffscreenCanvas(maxX - minX + 1, maxY - minY + 1);
    chartCache = {
      isoKey,
      bucket: -1,
      canvas,
      ctx: chartCtx,
      x: minX,
      y: minY,
    };
  }
  if (chartCache.bucket !== chartBucket) {
    chartCache.ctx.clearRect(0, 0, chartCache.canvas.width, chartCache.canvas.height);
    const sampleTick = Math.max(1, chartBucket * WALL_CHART_FRAME_MS);
    drawWallChartBoard(
      chartCache.ctx,
      offsetIso(iso, chartCache.x, chartCache.y),
      WALL_CHART_COL,
      'back',
      WALL_CHART_Z,
      sampleTick,
    );
    chartCache.bucket = chartBucket;
    chartCache.texture?.source.update();
  }
  return chartCache;
}

function getOrCreateSconceFrames(iso: IsoProjection, timeMode: AtmosphereTime): SconceFrame[] {
  let sconceFrames = sconceCache.get(timeMode);
  if (!sconceFrames) {
    // Night outer glow max radius is 17 * RENDER_SCALE (center offset -3 * RENDER_SCALE);
    // 20 * RENDER_SCALE padding on top/left/right and 16 * RENDER_SCALE below prevents any clipping.
    const anchorX = 20 * RENDER_SCALE;
    const anchorY = 20 * RENDER_SCALE;
    const width = 40 * RENDER_SCALE;
    const height = 36 * RENDER_SCALE;
    const localIso: IsoProjection = {
      originX: anchorX,
      originY: anchorY,
      tw: iso.tw,
      th: iso.th,
      pt: () => ({ x: anchorX, y: anchorY }),
    };
    sconceFrames = SCONCE_SAMPLE_TICKS.map((sampleTick) => {
      const { canvas, ctx: sconceCtx } = createOffscreenCanvas(width, height);
      drawWallSconce(sconceCtx, localIso, 0, 0, timeMode, sampleTick);
      return { canvas, anchorX, anchorY };
    });
    sconceCache.set(timeMode, sconceFrames);
  }
  return sconceFrames;
}

export function drawCachedWallFixtures(
  ctx: CanvasRenderingContext2D,
  iso: IsoProjection,
  timeMode: AtmosphereTime,
  tick: number,
): void {
  // 1. Wall clock (repaints at 1 FPS when wall-clock second changes)
  const clock = updateClockCache(iso);
  ctx.drawImage(clock.canvas, clock.x, clock.y);

  // 2. Wall chart board (repaints at 5 FPS on a 200ms cadence)
  const chart = updateChartCache(iso, tick);
  ctx.drawImage(chart.canvas, chart.x, chart.y);

  // 3. Wall sconces (4 shared flicker phase frames per timeMode, staggered across all 7 sconces)
  const sconceFrames = getOrCreateSconceFrames(iso, timeMode);
  const phaseBase = Math.floor(tick / SCONCE_FRAME_MS);
  const frameCount = sconceFrames.length;
  for (let i = 0; i < WALL_SCONCES.length; i += 1) {
    const [col, row] = WALL_SCONCES[i]!;
    const p = iso.pt(col, row, 38);
    const frameIndex = (((phaseBase + i) % frameCount) + frameCount) % frameCount;
    const frame = sconceFrames[frameIndex]!;
    ctx.drawImage(frame.canvas, p.x - frame.anchorX, p.y - frame.anchorY);
  }
}

export function emitCachedWallFixtureSprites(
  emit: (texture: Texture, x: number, y: number) => void,
  iso: IsoProjection,
  timeMode: AtmosphereTime,
  tick: number,
): void {
  // 1. Wall clock (updates GPU texture only when second changes)
  const clock = updateClockCache(iso);
  clock.texture ??= createCanvasTexture(clock.canvas);
  emit(clock.texture, clock.x, clock.y);

  // 2. Wall chart board (updates GPU texture only on 200ms cadence)
  const chart = updateChartCache(iso, tick);
  chart.texture ??= createCanvasTexture(chart.canvas);
  emit(chart.texture, chart.x, chart.y);

  // 3. Wall sconces (4 shared GPU textures per timeMode, never re-uploaded after creation)
  const sconceFrames = getOrCreateSconceFrames(iso, timeMode);
  const phaseBase = Math.floor(tick / SCONCE_FRAME_MS);
  const frameCount = sconceFrames.length;
  for (let i = 0; i < WALL_SCONCES.length; i += 1) {
    const [col, row] = WALL_SCONCES[i]!;
    const p = iso.pt(col, row, 38);
    const frameIndex = (((phaseBase + i) % frameCount) + frameCount) % frameCount;
    const frame = sconceFrames[frameIndex]!;
    frame.texture ??= createCanvasTexture(frame.canvas);
    emit(frame.texture, p.x - frame.anchorX, p.y - frame.anchorY);
  }
}

function getOrCreateWindowShafts(iso: IsoProjection, timeMode: AtmosphereTime): CachedOverlayCanvas {
  const key = `${timeMode}:${getIsoKey(iso)}`;
  let entry = windowShaftCache.get(key);
  if (!entry) {
    const offscreen = createOffscreenCanvas(DIORAMA_CANVAS_W, DIORAMA_CANVAS_H);
    const shaftCol =
      timeMode === 'morning'
        ? 'rgba(226,232,240,0.15)'
        : timeMode === 'sunset'
          ? 'rgba(253,186,116,0.13)'
          : 'rgba(148,163,184,0.07)';
    for (const { row, width } of ROOM_WINDOWS) {
      pxPoly(
        offscreen.ctx,
        [
          iso.pt(0, row, 38),
          iso.pt(0, row + width, 38),
          iso.pt(6.8, row + width, 0),
          iso.pt(6.8, row, 0),
        ],
        shaftCol,
        null,
        true,
      );
    }
    entry = { canvas: offscreen.canvas };
    windowShaftCache.set(key, entry);
  }
  return entry;
}

export function drawCachedWindowShafts(
  ctx: CanvasRenderingContext2D,
  iso: IsoProjection,
  timeMode: AtmosphereTime,
): void {
  ctx.drawImage(getOrCreateWindowShafts(iso, timeMode).canvas, 0, 0);
}

export function getWindowShaftsTexture(
  iso: IsoProjection,
  timeMode: AtmosphereTime,
): Texture {
  const entry = getOrCreateWindowShafts(iso, timeMode);
  entry.texture ??= createCanvasTexture(entry.canvas);
  return entry.texture;
}

function getOrCreateFrontCutawayRim(
  iso: IsoProjection,
  pal: IsoPaletteStyle,
): CachedOverlayCanvas {
  const key = `${pal.wallTop}:${pal.wallL}:${pal.wallR}:${getIsoKey(iso)}`;
  let entry = frontCutawayRimCache.get(key);
  if (!entry) {
    const offscreen = createOffscreenCanvas(DIORAMA_CANVAS_W, DIORAMA_CANVAS_H);
    drawFrontCutawayRim(offscreen.ctx, iso, pal, ROOM_LOCAL_COLS, ROOM_LOCAL_ROWS);
    entry = { canvas: offscreen.canvas };
    frontCutawayRimCache.set(key, entry);
  }
  return entry;
}

export function drawCachedFrontCutawayRim(
  ctx: CanvasRenderingContext2D,
  iso: IsoProjection,
  pal: IsoPaletteStyle,
): void {
  ctx.drawImage(getOrCreateFrontCutawayRim(iso, pal).canvas, 0, 0);
}

export function getFrontCutawayRimTexture(
  iso: IsoProjection,
  pal: IsoPaletteStyle,
): Texture {
  const entry = getOrCreateFrontCutawayRim(iso, pal);
  entry.texture ??= createCanvasTexture(entry.canvas);
  return entry.texture;
}

export function drawRoomArchitecture(
  ctx: CanvasRenderingContext2D,
  iso: IsoProjection,
  theme: ProjectTheme,
  timeMode: AtmosphereTime,
  floorplan: Floorplan,
  showCarpets = true,
  includeWallFixtures = true,
): void {
  ctx.clearRect(0, 0, DIORAMA_CANVAS_W, DIORAMA_CANVAS_H);
  const pal = ISO_PALETTES[theme.palette.name];
  const cols = ROOM_LOCAL_COLS;
  const rows = ROOM_LOCAL_ROWS;
  drawRoomShell(ctx, iso, pal, cols, rows, WALL_HEIGHT, SLAB_HEIGHT);

  for (const { row, width } of ROOM_WINDOWS) {
    drawWallWindow(ctx, iso, row, width, timeMode);
    drawWindowView(ctx, iso, row, width, timeMode, theme.seed);
  }
  for (const item of floorplan.furniture) {
    if (item.kind === 'whiteboard') drawWallWhiteboard(ctx, iso, item.col - FLOOR_LEFT);
  }
  for (const { col, purple } of WALL_POSTERS) {
    drawWallPoster(ctx, iso, col, purple);
  }
  drawWallDoor(ctx, iso, DOOR_COL);
  drawWallCalendar(ctx, iso, 17.75, 'back', 29);
  if (includeWallFixtures) {
    drawAnimatedWallFixtures(ctx, iso, timeMode, 0);
  }

  drawParquetFloor(ctx, iso, pal, cols, rows);
  drawZoneRug(ctx, iso, ...ZONE_RUG_BOUNDS.planning, pal.rugPlan, pal.rugPlanBorder);
  drawZoneRug(ctx, iso, ...ZONE_RUG_BOUNDS.dev, pal.rugDev, pal.rugDevBorder);
  drawZoneRug(ctx, iso, ...ZONE_RUG_BOUNDS.qa, pal.rugQa, pal.rugQaBorder);
  drawZoneRug(ctx, iso, ...ZONE_RUG_BOUNDS.pantry, '#764d48', '#b97960');
  drawZoneRug(ctx, iso, ...ZONE_RUG_BOUNDS.print, pal.rugPantry, '#5b6c80');
  const loungeColor = '#' + theme.palette.rugLounge.toString(16).padStart(6, '0');
  drawZoneRug(ctx, iso, ...ZONE_RUG_BOUNDS.lounge, loungeColor, pal.rugLoungeBorder);
  drawZoneRug(ctx, iso, ...ZONE_RUG_BOUNDS.petCorner, pal.rugPet, '#2d332e');
  // Flat woven paw prints stay beneath the pets and never obstruct a path.
  const s = RENDER_SCALE;
  for (const [col, row] of [[30.1, 12.2], [30.9, 13.5], [32.5, 14], [33.2, 15.2]] as const) {
    const { x, y } = iso.pt(col, row);
    const thread = '#65705a';
    pxOval(ctx, x, y, 2, 1, thread);
    ctx.fillRect(x - 3 * s, y - 2 * s, s, s);
    ctx.fillRect(x - s, y - 3 * s, s, s);
    ctx.fillRect(x + s, y - 3 * s, s, s);
    ctx.fillRect(x + 3 * s, y - 2 * s, s, s);
  }

  if (showCarpets) {
    drawNamedCarpet(ctx, iso, ...NAMED_CARPET_BOUNDS.planning, '#283645', '#68899e', 'PLANNING');
    drawNamedCarpet(ctx, iso, ...NAMED_CARPET_BOUNDS.dev, '#3a4f36', '#83a679', 'DEV');
    drawNamedCarpet(ctx, iso, ...NAMED_CARPET_BOUNDS.qa, '#243742', '#6ea4bf', 'QA');
    drawNamedCarpet(ctx, iso, ...NAMED_CARPET_BOUNDS.lounge, '#292e3a', '#7c879e', 'LOUNGE');
  }
}
