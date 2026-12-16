import { DOOR, FLOOR_LEFT, FLOOR_TOP, ROOM_COLS, ROOM_ROWS } from '../simulation/floorplan.ts';

// The room shell, canvas and navigation grid share the same interior bounds.
export const RENDER_SCALE = 2;
export const ROOM_LOCAL_COLS = ROOM_COLS - FLOOR_LEFT - 1;
export const ROOM_LOCAL_ROWS = ROOM_ROWS - FLOOR_TOP - 1;
export const ISO_TILE_W = 24 * RENDER_SCALE;
export const ISO_TILE_H = 12 * RENDER_SCALE;
export const WALL_HEIGHT = 60;
export const SLAB_HEIGHT = 11;
export const ISO_ORIGIN_X = ROOM_LOCAL_ROWS * ISO_TILE_W / 2 + 22 * RENDER_SCALE;
export const ISO_ORIGIN_Y = (WALL_HEIGHT + 18) * RENDER_SCALE;
export const DIORAMA_CANVAS_W = ISO_ORIGIN_X + ROOM_LOCAL_COLS * ISO_TILE_W / 2 + 22 * RENDER_SCALE;
export const DIORAMA_CANVAS_H =
  ISO_ORIGIN_Y + (ROOM_LOCAL_COLS + ROOM_LOCAL_ROWS) * ISO_TILE_H / 2 + (SLAB_HEIGHT + 15) * RENDER_SCALE;
export const ROOM_GAP_X = 16 * RENDER_SCALE;
export const ROOM_GAP_Y = 20 * RENDER_SCALE;

export const ROOM_WINDOWS = [
  { row: 1.8, width: 6.2 },
  { row: 10.5, width: 7.4 },
] as const;
export const WALL_POSTERS = [
  { col: 13.8, purple: false },
  { col: 21.2, purple: true },
  { col: 32.8, purple: false },
] as const;
export const DOOR_COL = DOOR.col - FLOOR_LEFT;
export const WALL_SCONCES = [
  [0.05, 0.8],
  [0.05, 9.2],
  [0.05, 19.0],
  [9.25, 0.05],
  [12.7, 0.05],
  [24.2, 0.05],
  [31.7, 0.05],
] as const;

// Bounds in local floor coordinates [col, row, width, height].
export const ZONE_RUG_BOUNDS = {
  planning: [1.25, 1.3, 7.4, 5.4],
  dev: [11.55, 0.6, 14.9, 7.1],
  qa: [27.7, 0.55, 7.9, 6.85],
  pantry: [1.65, 14.4, 6.95, 4.3],
  print: [10.9, 14.1, 5.25, 4.5],
  lounge: [18.85, 10.55, 8.4, 7.95],
  petCorner: [28.55, 11.05, 7.15, 8.25],
} as const;

export const NAMED_CARPET_BOUNDS = {
  planning: [2.25, 6.35, 5.0, 1.2],
  dev: [16.3, 7.15, 4.2, 1.2],
  qa: [29.7, 7.05, 3.8, 1.2],
  lounge: [20.6, 18.25, 4.2, 1.2],
} as const;

// Positions relative to the furniture footprint. Heights are in pixels.
export const COFFEE_STEAM = { id: 'coffee-bar', col: 0.82, row: 0.95, height: 25 };
export const LAVA_GLOW = { col: 0.5, row: 0.5, height: 13 };
export const GUEST_LAMP = { col: 1.5, row: 0.8, height: 16, tint: 0x70d9ff, scale: 0.8 };
export const QA_GLOW = { id: 'qa-led', col: 0.45, row: 0.45, height: 15 };
export const NIGHT_LAMPS = [
  { id: 'desk-0', col: 1.5, row: 0.5, height: 16, tint: 0xfbbf24, scale: 1.05 },
  { id: 'desk-4', col: 1.5, row: 0.5, height: 16, tint: 0xfbbf24, scale: 1.05 },
  { id: 'desk-2', col: 1.5, row: 0.5, height: 16, tint: 0x4ade80, scale: 0.75 },
  { id: 'coffee-bar', col: 2.5, row: 0.8, height: 16, tint: 0xfbbf24, scale: 1.15 },
] as const;
