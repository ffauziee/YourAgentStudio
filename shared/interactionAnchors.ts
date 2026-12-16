import { FURNITURE_CATALOG, rotateTileOffset } from './furnitureCatalog.ts';
import { isTransitTile, tileKey } from './layoutGrid.ts';
import type {
  ChairSitSlot, DeskSlot, Floorplan, FurnitureKind, FurnitureRect, PetInteractionSpot, TileCoord,
} from './layoutSchema.ts';

function offset(origin: TileCoord, col: number, row: number): TileCoord {
  return { col: origin.col + col, row: origin.row + row };
}

function itemOffset(item: FurnitureRect, dc: number, dr: number): TileCoord {
  const base = FURNITURE_CATALOG[item.kind];
  const rotated = rotateTileOffset(base.width, base.height, dc, dr, item.facing);
  return { col: item.col + rotated.col, row: item.row + rotated.row };
}

export function deskSlot(desk: FurnitureRect): DeskSlot {
  if (desk.deskIndex === undefined) throw new Error(`Missing workstation index for ${desk.id}`);
  const base = FURNITURE_CATALOG.desk;
  return {
    index: desk.deskIndex,
    deskCol: desk.col,
    deskRow: desk.row,
    seat: itemOffset(desk, Math.floor(base.width / 2), base.height),
    visit: itemOffset(desk, base.width, base.height),
  };
}

type RoomGrid = Pick<Floorplan, 'walkable' | 'rows' | 'cols' | 'desks'>;

// Keep exact interaction points for validation. Only free-roaming destinations
// may be moved to a nearby unoccupied floor tile.
function roamingTiles(grid: RoomGrid, preferred: TileCoord[]): TileCoord[] {
  const taken = new Set<string>();
  const available = (t: TileCoord) =>
    isTransitTile(grid, t.col, t.row) && !taken.has(tileKey(t));
  const result = preferred.map((tile) => {
    if (!available(tile)) return null;
    taken.add(tileKey(tile));
    return tile;
  });

  return result.map((tile, index) => {
    if (tile) return tile;
    const origin = preferred[index]!;
    let nearest: TileCoord | undefined;
    let distance = Infinity;
    for (let row = 0; row < grid.rows; row++) {
      for (let col = 0; col < grid.cols; col++) {
        const d = Math.abs(col - origin.col) + Math.abs(row - origin.row);
        if (d < distance && available({ col, row })) {
          nearest = { col, row };
          distance = d;
        }
      }
    }
    if (!nearest) throw new Error('Insufficient floor space for pet roaming');
    taken.add(tileKey(nearest));
    return nearest;
  });
}

export function interactionAnchors(
  furniture: FurnitureRect[], grid: RoomGrid, owners?: Map<TileCoord, FurnitureRect>,
) {
  // Track the originating prop by tile identity. Different activities can
  // legitimately share a location and still need independent diagnostics.
  function target(item: FurnitureRect, col: number, row: number) {
    const tile = itemOffset(item, col, row);
    owners?.set(tile, item);
    return tile;
  }
  const baseOf = (item: FurnitureRect) => FURNITURE_CATALOG[item.kind];
  const items = (kind: FurnitureKind) => furniture.filter(item => item.kind === kind);
  const required = (kind: FurnitureKind) => {
    const item = furniture.find(entry => entry.kind === kind);
    if (!item) throw new Error(`Missing required furniture: ${kind}`);
    return item;
  };
  const table = required('planning_table');
  const tableBase = baseOf(table);
  const planningSlots = [
    target(table, 2, -1),
    ...items('whiteboard').map(board => target(board, 1, baseOf(board).height)),
    target(table, 0, -1), target(table, 1, tableBase.height), target(table, 3, tableBase.height),
  ];

  const qaSlots = items('qa_bench').flatMap(bench => {
    const b = baseOf(bench);
    return [target(bench, 0, b.height), target(bench, 2, b.height)];
  });
  for (const rack of items('server_rack')) {
    const r = baseOf(rack);
    qaSlots.splice(2, 0, target(rack, -1, r.height - 1));
    qaSlots.push(target(rack, 0, r.height + 1));
  }

  const bar = required('coffee_bar');
  const barBase = baseOf(bar);
  const coffeeSlots = [
    target(bar, 1, barBase.height), target(bar, 3, barBase.height),
    target(bar, barBase.width, 1), target(bar, -1, 1),
  ];

  // Optional furniture interaction tiles stay out of `owners` so moving/removing
  // optional props in the layout editor never triggers false access errors.
  function optionalSpots(
    props: FurnitureRect[],
    offsetsFor: (item: FurnitureRect) => TileCoord[],
    maxPerItem = 1,
  ): TileCoord[] {
    const seen = new Set<string>();
    const out: TileCoord[] = [];
    for (const item of props) {
      let added = 0;
      for (const tile of offsetsFor(item)) {
        const key = tileKey(tile);
        if (isTransitTile(grid, tile.col, tile.row) && !seen.has(key)) {
          seen.add(key);
          out.push(tile);
          added += 1;
          if (added >= maxPerItem) break;
        }
      }
    }
    return out;
  }

  const frontThenSides = (item: FurnitureRect): TileCoord[] => {
    const base = baseOf(item);
    const candidates: TileCoord[] = [];
    for (let dc = 0; dc < base.width; dc += 1) {
      candidates.push(itemOffset(item, dc, base.height));
    }
    candidates.push(
      itemOffset(item, -1, 0),
      itemOffset(item, base.width, 0),
      itemOffset(item, 0, -1),
    );
    return candidates;
  };

  const hydrateSlots = optionalSpots(
    [...items('water_cooler'), ...items('beverage_fridge')],
    frontThenSides,
    2,
  );
  const printSlots = optionalSpots(
    [...items('photocopier'), ...items('drawer_desk')],
    frontThenSides,
    2,
  );
  const readSlots = optionalSpots(
    [
      ...items('bookshelf'),
      ...items('display_cabinet'),
      ...items('binder_cabinet'),
      ...items('wood_cabinet'),
    ],
    frontThenSides,
    2,
  );
  const supplySlots = optionalSpots(
    items('boxes'),
    frontThenSides,
    2,
  );
  const cardinalAround = (item: FurnitureRect): TileCoord[] => [
    offset(item, 0, item.height),
    offset(item, item.width, 0),
    offset(item, -1, 0),
    offset(item, 0, -1),
  ];
  const chillSlots = optionalSpots(items('lava_lamp'), cardinalAround, 1);
  const qaBeaconSlots = optionalSpots(items('qa_led_pillar'), cardinalAround, 1);

  // Every standalone chair gets a walkable approach tile
  // so idle developers can walk up and sit directly on the chair cushion.
  const chairSitSlots: ChairSitSlot[] = [];
  const usedChairApproaches = new Set<string>();
  for (const chair of furniture) {
    const { kind } = chair;
    if (kind !== 'coral_chair' && kind !== 'blue_swivel_chair' && kind !== 'cafe_chair') continue;
    const f = chair.facing ?? 'south';
    const candidates: TileCoord[] =
      kind !== 'blue_swivel_chair'
        ? f === 'north'
          ? [offset(chair, 0, -1), offset(chair, 1, 0), offset(chair, -1, 0), offset(chair, 0, 1)]
          : f === 'east'
            ? [offset(chair, 1, 0), offset(chair, 0, 1), offset(chair, 0, -1), offset(chair, -1, 0)]
            : f === 'west'
              ? [offset(chair, -1, 0), offset(chair, 0, 1), offset(chair, 0, -1), offset(chair, 1, 0)]
              : [offset(chair, 0, 1), offset(chair, 1, 0), offset(chair, -1, 0), offset(chair, 0, -1)]
        : [
            itemOffset(chair, 0, -1),
            itemOffset(chair, 1, 0),
            itemOffset(chair, -1, 0),
            itemOffset(chair, 0, 1),
          ];
    const open = candidates.filter((t) => isTransitTile(grid, t.col, t.row));
    const chosen = open.find((t) => !usedChairApproaches.has(tileKey(t))) ?? open[0];
    if (chosen) {
      usedChairApproaches.add(tileKey(chosen));
      chairSitSlots.push({
        col: chosen.col,
        row: chosen.row,
        chairId: chair.id,
        chairCol: chair.col,
        chairRow: chair.row,
        kind,
        facing: chair.facing,
      });
    }
  }

  const isAdjacentToItem = (col: number, row: number, item: FurnitureRect): boolean => {
    const insideCols = col >= item.col && col < item.col + item.width;
    const insideRows = row >= item.row && row < item.row + item.height;
    return (
      (insideCols && (row === item.row - 1 || row === item.row + item.height)) ||
      (insideRows && (col === item.col - 1 || col === item.col + item.width))
    );
  };

  // Café table eating/coffee uses adjacent seated chairs whenever available,
  // falling back to standing tiles if chairs around the café table are removed.
  const cafeSeen = new Set<string>();
  const cafeSlots: TileCoord[] = [];
  const pushCafeSlot = (tile: TileCoord) => {
    const key = tileKey(tile);
    if (!cafeSeen.has(key)) {
      cafeSeen.add(key);
      cafeSlots.push(tile);
    }
  };
  for (const cafeTable of items('cafe_table')) {
    const adjacentChairs = chairSitSlots.filter((s) =>
      isAdjacentToItem(s.chairCol, s.chairRow, cafeTable),
    );
    if (adjacentChairs.length > 0) {
      for (const chairSlot of adjacentChairs) {
        pushCafeSlot({ col: chairSlot.col, row: chairSlot.row });
      }
    } else {
      const fallback = optionalSpots(
        [cafeTable],
        (item) => {
          const base = baseOf(item);
          return [
            itemOffset(item, -1, 0),
            itemOffset(item, base.width, 0),
            itemOffset(item, Math.floor(base.width / 2), -1),
            itemOffset(item, Math.floor(base.width / 2), base.height),
          ];
        },
        2,
      );
      for (const tile of fallback) pushCafeSlot(tile);
    }
  }
  const loungeTableSlots = optionalSpots(
    items('coffee_table'),
    (item) => {
      const base = baseOf(item);
      return [
        itemOffset(item, -1, 0),
        itemOffset(item, base.width, 0),
        itemOffset(item, Math.floor(base.width / 2), -1),
        itemOffset(item, Math.floor(base.width / 2), base.height),
      ];
    },
    2,
  );
  for (const tile of loungeTableSlots) pushCafeSlot(tile);

  const loungeSitSlots = furniture.flatMap(sofa => {
    if (sofa.kind !== 'blue_sofa' && sofa.kind !== 'couch') return [];
    const base = baseOf(sofa);
    const row = sofa.kind === 'blue_sofa' ? base.height : -1;
    return [target(sofa, 1, row), target(sofa, 3, row)];
  });

  const tree = required('cat_tree');
  const bed = required('pet_bed');
  const bowls = required('pet_bowls');
  const toys = required('pet_toys');
  const petInteractions: PetInteractionSpot[] = [
    {
      id: tree.id, furnitureKind: 'cat_tree', furnitureTile: offset(tree, 0, 0),
      standTile: target(tree, 0, baseOf(tree).height), species: 'cat', modes: ['scratch', 'perch'],
    },
    {
      id: bed.id, furnitureKind: 'pet_bed', furnitureTile: offset(bed, 0, 0),
      standTile: target(bed, 1, baseOf(bed).height), species: 'both', modes: ['bed_nap'],
    },
    {
      id: bowls.id, furnitureKind: 'pet_bowls', furnitureTile: offset(bowls, 0, 0),
      standTile: target(bowls, 0, baseOf(bowls).height), species: 'both', modes: ['eat'],
    },
    {
      id: toys.id, furnitureKind: 'pet_toys', furnitureTile: offset(toys, 0, 0),
      standTile: target(toys, 0, -1), species: 'dog', modes: ['play'],
    },
  ];
  const petPlaySlots = [target(toys, -1, -2), target(toys, 1, -2), target(tree, -1, 2)];
  const preferredSpots = [
    itemOffset(bed, 0, -1), itemOffset(bed, 2, 1), itemOffset(bed, 1, 1),
    itemOffset(bowls, -1, 1), itemOffset(bowls, 0, 1), itemOffset(toys, 1, -1),
  ];
  const petRoamWaypoints = roamingTiles(grid, [
    ...preferredSpots,
    ...[[2, 9], [9, 11], [11, 8], [17, 9], [24, 8], [29, 8],
      [33, 9], [28, 14], [8, 19], [11, 21], [18, 18], [26, 19]]
      .map(([col, row]) => ({ col, row })),
  ]);
  const petSpots = petRoamWaypoints.slice(0, preferredSpots.length);
  return {
    planningSlots, qaSlots, coffeeSlots, cafeSlots, hydrateSlots, printSlots, readSlots,
    supplySlots, chillSlots, qaBeaconSlots, chairSitSlots,
    loungeSitSlots, petPlaySlots, petSpots, petRoamWaypoints, petInteractions,
  };
}
