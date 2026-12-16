import { FLOOR_LEFT, FLOOR_TOP, ROOM_COLS, type Floorplan, type TileCoord } from './layoutSchema.ts';

export const CARDINAL_DIRS: readonly TileCoord[] = [
  { col: 0, row: -1 },
  { col: 1, row: 0 },
  { col: 0, row: 1 },
  { col: -1, row: 0 },
];

export const DOOR = { col: FLOOR_LEFT + 10, row: FLOOR_TOP, width: 2, height: 1 } as const;
export const CORRIDOR = { col: FLOOR_LEFT, row: 13, width: ROOM_COLS - FLOOR_LEFT - 1, height: 2 } as const;

// Return every grid tile covered by a footprint rectangle.
export function coveredTiles(rect: TileCoord & { width: number; height: number }): TileCoord[] {
  const tiles: TileCoord[] = [];
  for (let dy = 0; dy < rect.height; dy++) {
    for (let dx = 0; dx < rect.width; dx++) {
      tiles.push({ col: rect.col + dx, row: rect.row + dy });
    }
  }
  return tiles;
}

export function tileKey(tile: TileCoord): string {
  return `${tile.col},${tile.row}`;
}

export function tilesEqual(a: TileCoord, b: TileCoord): boolean {
  return a.col === b.col && a.row === b.row;
}

export function isWalkable(
  floorplan: Pick<Floorplan, 'walkable' | 'cols' | 'rows'>,
  col: number,
  row: number,
): boolean {
  if (col < 0 || col >= floorplan.cols || row < 0 || row >= floorplan.rows) {
    return false;
  }
  return floorplan.walkable[row]?.[col] === true;
}

// A desk chair is only usable as the owner's start or destination.
export function isTransitTile(
  floorplan: Pick<Floorplan, 'walkable' | 'cols' | 'rows' | 'desks'>,
  col: number,
  row: number,
): boolean {
  return isWalkable(floorplan, col, row) &&
    !floorplan.desks.some(({ seat }) => seat.col === col && seat.row === row);
}

export function getNearestWalkable(
  floorplan: Floorplan,
  target: TileCoord,
): TileCoord {
  const clampedCol = Math.max(0, Math.min(floorplan.cols - 1, Math.round(target.col)));
  const clampedRow = Math.max(0, Math.min(floorplan.rows - 1, Math.round(target.row)));

  if (isWalkable(floorplan, clampedCol, clampedRow)) {
    return { col: clampedCol, row: clampedRow };
  }

  // Scan successive rings for the nearest walkable tile.
  const maxRadius = Math.max(floorplan.cols, floorplan.rows);
  for (let radius = 1; radius <= maxRadius; radius += 1) {
    for (let dy = -radius; dy <= radius; dy += 1) {
      for (let dx = -radius; dx <= radius; dx += 1) {
        if (Math.abs(dx) !== radius && Math.abs(dy) !== radius) {
          continue;
        }
        const c = clampedCol + dx;
        const r = clampedRow + dy;
        if (isWalkable(floorplan, c, r)) {
          return { col: c, row: r };
        }
      }
    }
  }

  return { col: 11, row: 9 };
}
