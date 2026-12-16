import type {
  FurnitureKind,
  FurniturePlacement,
  PartitionKind,
  RoomPartition,
  TileCoord,
} from './layoutSchema.ts';

export type FurnitureFacing = NonNullable<FurniturePlacement['facing']>;

export interface FurnitureDefinition {
  name: string;
  category: 'workspace' | 'meeting' | 'equipment' | 'pantry' | 'lounge' | 'decor' | 'pets';
  width: number;
  height: number;
  // Keep all required items and at least one member of each group (qa, sofa).
  rule: 'fixed' | 'required' | 'qa' | 'sofa' | 'optional';
  rotatable?: boolean;
}

export const FURNITURE_CATALOG: Readonly<Record<FurnitureKind, FurnitureDefinition>> = {
  desk: { name: 'Developer workstation', category: 'workspace', width: 3, height: 1, rule: 'required', rotatable: true },
  blue_swivel_chair: { name: 'Blue swivel chair', category: 'workspace', width: 1, height: 1, rule: 'optional', rotatable: true },
  drawer_desk: { name: 'Guest workstation', category: 'workspace', width: 3, height: 2, rule: 'optional', rotatable: true },
  coral_chair: { name: 'Coral swivel chair', category: 'workspace', width: 1, height: 1, rule: 'optional', rotatable: true },
  binder_cabinet: { name: 'Binder cabinet', category: 'workspace', width: 2, height: 1, rule: 'optional', rotatable: true },
  wood_cabinet: { name: 'Wood cabinet', category: 'workspace', width: 2, height: 1, rule: 'optional', rotatable: true },

  whiteboard: { name: 'Whiteboard', category: 'meeting', width: 3, height: 1, rule: 'fixed' },
  planning_table: { name: 'Planning table', category: 'meeting', width: 4, height: 2, rule: 'required', rotatable: true },

  qa_bench: { name: 'QA bench', category: 'equipment', width: 4, height: 1, rule: 'qa', rotatable: true },
  qa_led_pillar: { name: 'QA beacon', category: 'equipment', width: 1, height: 1, rule: 'required', rotatable: true },
  server_rack: { name: 'Server rack', category: 'equipment', width: 2, height: 3, rule: 'optional', rotatable: true },
  photocopier: { name: 'Photocopier', category: 'equipment', width: 2, height: 1, rule: 'optional', rotatable: true },
  extinguisher: { name: 'Fire extinguisher', category: 'equipment', width: 1, height: 1, rule: 'optional', rotatable: true },
  boxes: { name: 'Cardboard boxes', category: 'equipment', width: 2, height: 2, rule: 'optional', rotatable: true },

  coffee_bar: { name: 'Coffee bar', category: 'pantry', width: 5, height: 2, rule: 'required', rotatable: true },
  cafe_table: { name: 'Café table', category: 'pantry', width: 1, height: 1, rule: 'optional', rotatable: true },
  cafe_chair: { name: 'Café chair', category: 'pantry', width: 1, height: 1, rule: 'optional', rotatable: true },
  water_cooler: { name: 'Water cooler', category: 'pantry', width: 1, height: 1, rule: 'optional', rotatable: true },
  beverage_fridge: { name: 'Beverage fridge', category: 'pantry', width: 2, height: 1, rule: 'optional', rotatable: true },

  coffee_table: { name: 'Coffee table', category: 'lounge', width: 3, height: 1, rule: 'optional', rotatable: true },
  blue_sofa: { name: 'Blue sofa', category: 'lounge', width: 4, height: 2, rule: 'sofa', rotatable: true },
  couch: { name: 'Couch', category: 'lounge', width: 5, height: 2, rule: 'sofa', rotatable: true },
  bookshelf: { name: 'Bookshelf', category: 'lounge', width: 3, height: 1, rule: 'optional', rotatable: true },
  display_cabinet: { name: 'Display cabinet', category: 'lounge', width: 2, height: 1, rule: 'optional', rotatable: true },

  potted_tree: { name: 'Potted tree', category: 'decor', width: 1, height: 1, rule: 'optional', rotatable: true },
  plant: { name: 'Plant', category: 'decor', width: 1, height: 1, rule: 'optional', rotatable: true },
  cactus: { name: 'Potted cactus', category: 'decor', width: 1, height: 1, rule: 'optional', rotatable: true },
  bonsai: { name: 'Bonsai', category: 'decor', width: 1, height: 1, rule: 'optional', rotatable: true },
  lava_lamp: { name: 'Lava lamp', category: 'decor', width: 1, height: 1, rule: 'optional', rotatable: true },

  cat_tree: { name: 'Cat tree', category: 'pets', width: 2, height: 1, rule: 'required', rotatable: true },
  pet_bed: { name: 'Pet bed', category: 'pets', width: 2, height: 1, rule: 'required', rotatable: true },
  pet_bowls: { name: 'Pet bowls', category: 'pets', width: 2, height: 1, rule: 'required', rotatable: true },
  pet_toys: { name: 'Toy basket', category: 'pets', width: 2, height: 1, rule: 'required', rotatable: true },
};

/** Rotated tile footprint dimensions for a furniture item. */
export function furnitureDimensions(
  kind: FurnitureKind,
  facing?: FurnitureFacing,
): { width: number; height: number } {
  const { width, height } = FURNITURE_CATALOG[kind];
  if (facing === 'east' || facing === 'west') {
    return { width: height, height: width };
  }
  return { width, height };
}

/** Rotate a discrete tile offset relative to an unrotated (baseW x baseH) south-facing item. */
export function rotateTileOffset(
  baseW: number,
  baseH: number,
  dc: number,
  dr: number,
  facing?: FurnitureFacing,
): TileCoord {
  switch (facing) {
    case 'west':
      return { col: baseH - 1 - dr, row: dc };
    case 'north':
      return { col: baseW - 1 - dc, row: baseH - 1 - dr };
    case 'east':
      return { col: dr, row: baseW - 1 - dc };
    default:
      return { col: dc, row: dr };
  }
}

/** Rotate a continuous local coordinate inside [0..baseW] x [0..baseH] around the item origin. */
export function rotateLocalPoint(
  baseW: number,
  baseH: number,
  u: number,
  v: number,
  facing?: FurnitureFacing,
): { u: number; v: number } {
  switch (facing) {
    case 'west':
      return { u: baseH - v, v: u };
    case 'north':
      return { u: baseW - u, v: baseH - v };
    case 'east':
      return { u: v, v: baseW - u };
    default:
      return { u, v };
  }
}

type PartitionDefinition = Pick<RoomPartition, 'width' | 'length' | 'height' | 'glass'>;

// Width and length are in tiles. Height is the vertical pixel extent.
export const PARTITION_CATALOG: Readonly<Record<PartitionKind, PartitionDefinition>> = {
  glass_long: { width: 1, length: 5, height: 10, glass: true },
  glass_short: { width: 1, length: 4, height: 10, glass: true },
  low_long: { width: 6, length: 1, height: 7, glass: false },
  low_short: { width: 5, length: 1, height: 7, glass: false },
  low_side: { width: 1, length: 3, height: 6, glass: false },
};
