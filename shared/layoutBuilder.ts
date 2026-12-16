import { createDefaultLayout } from './defaultLayout.ts';
import { furnitureDimensions, PARTITION_CATALOG } from './furnitureCatalog.ts';
import { deskSlot, interactionAnchors } from './interactionAnchors.ts';
import { coveredTiles } from './layoutGrid.ts';
import {
  FLOOR_LEFT, FLOOR_TOP, LAYOUT_VERSION, ROOM_COLS, ROOM_ROWS, TILE_SIZE,
  type Floorplan, type FurnitureRect, type StudioLayout, type TileCoord,
} from './layoutSchema.ts';

/** Compile placement data into the grid consumed by the renderer and simulation. */
export function createFloorplan(
  layout: StudioLayout = createDefaultLayout(),
  anchorOwners?: Map<TileCoord, FurnitureRect>,
): Floorplan {
  if (layout.version !== LAYOUT_VERSION) throw new Error('Unsupported layout version');
  const furniture = layout.furniture.map(item => {
    const { width, height } = furnitureDimensions(item.kind, item.facing);
    return { ...item, width, height };
  });
  const partitions = layout.partitions.map(item => ({ ...item, ...PARTITION_CATALOG[item.kind] }));
  const ids = new Set<string>();
  for (const item of [...furniture, ...partitions]) {
    if (!item.id || ids.has(item.id)) throw new Error(`Invalid or duplicate layout ID: ${item.id}`);
    ids.add(item.id);
  }

  const walkable: boolean[][] = Array.from({ length: ROOM_ROWS }, (_, row) =>
    Array.from({ length: ROOM_COLS }, (_, col) =>
      row >= FLOOR_TOP && row < ROOM_ROWS - 1 && col >= FLOOR_LEFT && col < ROOM_COLS - 1,
    ),
  );

  // A tile occupied by furniture or a partition is unavailable to pathfinding.
  for (const item of [...furniture, ...partitions.map(({ col, row, width, length }) => ({
    col, row, width, height: length,
  }))]) {
    for (const { col, row } of coveredTiles(item)) {
      if (row >= 0 && row < ROOM_ROWS && col >= 0 && col < ROOM_COLS) {
        walkable[row]![col] = false;
      }
    }
  }

  const desks = furniture.filter(item => item.kind === 'desk')
    .map(deskSlot)
    .sort((a, b) => a.index - b.index);
  const grid = { cols: ROOM_COLS, rows: ROOM_ROWS, walkable, desks };
  return {
    ...grid,
    tileSize: TILE_SIZE,
    furniture,
    partitions,
    ...interactionAnchors(furniture, grid, anchorOwners),
    zones: {
      planning: { minCol: 1, maxCol: 10, minRow: 5, maxRow: 14 },
      dev: { minCol: 11, maxCol: 27, minRow: 5, maxRow: 14 },
      qa: { minCol: 28, maxCol: 36, minRow: 5, maxRow: 14 },
      lounge: { minCol: 1, maxCol: 36, minRow: 15, maxRow: 24 },
    },
  };
}
