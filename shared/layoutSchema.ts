export const ROOM_COLS = 38;
export const ROOM_ROWS = 26;
export const FLOOR_LEFT = 1;
export const FLOOR_TOP = 5;
export const TILE_SIZE = 16;

export interface TileCoord {
  col: number;
  row: number;
}

export type FurnitureKind =
  | 'whiteboard'
  | 'planning_table'
  | 'desk'
  | 'qa_bench'
  | 'server_rack'
  | 'qa_led_pillar'
  | 'coffee_bar'
  | 'couch'
  | 'blue_sofa'
  | 'drawer_desk'
  | 'blue_swivel_chair'
  | 'display_cabinet'
  | 'coral_chair'
  | 'cafe_table'
  | 'cafe_chair'
  | 'beverage_fridge'
  | 'water_cooler'
  | 'photocopier'
  | 'binder_cabinet'
  | 'wood_cabinet'
  | 'boxes'
  | 'extinguisher'
  | 'potted_tree'
  | 'bonsai'
  | 'cactus'
  | 'coffee_table'
  | 'bookshelf'
  | 'plant'
  | 'lava_lamp'
  | 'cat_tree'
  | 'pet_bed'
  | 'pet_bowls'
  | 'pet_toys';

export const LAYOUT_VERSION = 1;

export type PartitionKind =
  | 'glass_long'
  | 'glass_short'
  | 'low_long'
  | 'low_short'
  | 'low_side';

export interface FurniturePlacement extends TileCoord {
  id: string;
  kind: FurnitureKind;
  deskIndex?: number;
  facing?: 'north' | 'south' | 'west' | 'east';
}

export interface PartitionPlacement extends TileCoord {
  id: string;
  kind: PartitionKind;
}

// Only placements belong in saved layouts. Dimensions and routes are derived.
export interface StudioLayout {
  version: typeof LAYOUT_VERSION;
  furniture: FurniturePlacement[];
  partitions: PartitionPlacement[];
}

export interface LayoutSnapshot {
  revision: number;
  layout: StudioLayout;
}

export interface LayoutState extends LayoutSnapshot {
  warning?: string;
}

export interface FurnitureRect extends FurniturePlacement {
  width: number;
  height: number;
}

export interface RoomPartition extends PartitionPlacement {
  width: number;
  length: number;
  height: number;
  glass: boolean;
}

export interface PetInteractionSpot {
  id: string;
  furnitureKind: 'cat_tree' | 'pet_bed' | 'pet_bowls' | 'pet_toys';
  furnitureTile: TileCoord;
  standTile: TileCoord;
  species: 'cat' | 'dog' | 'both';
  modes: ReadonlyArray<'scratch' | 'perch' | 'bed_nap' | 'eat' | 'play'>;
}

export interface DeskSlot {
  index: number;
  deskCol: number;
  deskRow: number;
  seat: TileCoord;
  visit: TileCoord;
}

export interface ChairSitSlot extends TileCoord {
  chairId: string;
  chairCol: number;
  chairRow: number;
  kind: 'coral_chair' | 'blue_swivel_chair' | 'cafe_chair';
  facing?: 'north' | 'south' | 'west' | 'east';
}

export interface ZoneBounds {
  minCol: number;
  maxCol: number;
  minRow: number;
  maxRow: number;
}

export interface Floorplan {
  cols: number;
  rows: number;
  tileSize: number;
  walkable: boolean[][];
  furniture: FurnitureRect[];
  partitions: RoomPartition[];
  desks: DeskSlot[];
  planningSlots: TileCoord[];
  qaSlots: TileCoord[];
  coffeeSlots: TileCoord[];
  cafeSlots: TileCoord[];
  hydrateSlots: TileCoord[];
  printSlots: TileCoord[];
  readSlots: TileCoord[];
  supplySlots: TileCoord[];
  chillSlots: TileCoord[];
  qaBeaconSlots: TileCoord[];
  chairSitSlots: ChairSitSlot[];
  loungeSitSlots: TileCoord[];
  petPlaySlots: TileCoord[];
  petSpots: TileCoord[];
  petRoamWaypoints: TileCoord[];
  petInteractions: PetInteractionSpot[];
  zones: {
    planning: ZoneBounds;
    dev: ZoneBounds;
    qa: ZoneBounds;
    lounge: ZoneBounds;
  };
}
