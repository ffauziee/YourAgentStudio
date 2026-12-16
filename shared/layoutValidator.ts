import { createDefaultLayout } from './defaultLayout.ts';
import { FURNITURE_CATALOG, PARTITION_CATALOG } from './furnitureCatalog.ts';
import { createFloorplan } from './layoutBuilder.ts';
import { nameOf, occupiedTiles, type Placement } from './layoutGeometry.ts';
import {
  CARDINAL_DIRS, CORRIDOR, DOOR, coveredTiles, isTransitTile, tileKey, tilesEqual,
} from './layoutGrid.ts';
import {
  FLOOR_LEFT, FLOOR_TOP, LAYOUT_VERSION, ROOM_COLS, ROOM_ROWS,
  type Floorplan, type FurnitureKind, type FurnitureRect, type StudioLayout, type TileCoord,
} from './layoutSchema.ts';

type ProblemCode =
  | 'invalid_layout' | 'invalid_item' | 'duplicate_id' | 'fixed_item' | 'required_item' | 'desk_index'
  | 'outside' | 'overlap' | 'door' | 'corridor'
  | 'door_access' | 'isolated_floor' | 'seat_access' | 'activity_access';

export interface LayoutIssue {
  code: ProblemCode;
  severity: 'error' | 'access';
  objectIds: string[];
  tiles: TileCoord[];
  message: string;
}

export interface LayoutValidation {
  valid: boolean;
  issues: LayoutIssue[];
  reachable: TileCoord[];
}

const defaultLayout = createDefaultLayout();
const fixed = defaultLayout.furniture.filter(item => FURNITURE_CATALOG[item.kind].rule === 'fixed');
const deskCount = defaultLayout.furniture.filter(item => item.kind === 'desk').length;
const entrance = coveredTiles(DOOR);
const aisle = coveredTiles(CORRIDOR);
const protectedAisle = new Set(aisle.map(tileKey));
type Occupancy = Map<string, Placement>;

function problem(code: ProblemCode, message: string, items: Placement[] = [], tiles: TileCoord[] = [],
  severity: LayoutIssue['severity'] = 'error'): LayoutIssue {
  return { code, message, severity, tiles, objectIds: [...new Set(items.map(i => i.id).filter(Boolean))] };
}

function checkPosition(item: Placement, tiles: TileCoord[], occupied: Occupancy): LayoutIssue | null {
  const outside = tiles.filter(t => t.col < FLOOR_LEFT || t.col >= ROOM_COLS - 1 ||
    t.row < FLOOR_TOP || t.row >= ROOM_ROWS - 1);
  if (outside.length) return problem('outside', 'Outside the studio', [item], outside);
  const door = tiles.filter(t => entrance.some(e => tilesEqual(e, t)));
  if (door.length) return problem('door', 'Keep the doorway clear', [item], door);
  const corridor = tiles.filter(t => protectedAisle.has(tileKey(t)));
  if (corridor.length) return problem('corridor', 'Keep both main aisle rows clear', [item], corridor);
  const overlap = tiles.filter(t => occupied.has(tileKey(t)));
  if (overlap.length) {
    const blockers = overlap.map(t => occupied.get(tileKey(t))!);
    return problem('overlap', 'Blocked by ' + nameOf(blockers[0]), [item, ...blockers], overlap);
  }
  return null;
}

function validPosition(item: Placement) {
  if (!Number.isSafeInteger(item.col) || !Number.isSafeInteger(item.row)) return false;
  if (item.kind !== 'desk') return true;
  const index = item.deskIndex;
  return index !== undefined && Number.isInteger(index) && index >= 0 && index < deskCount;
}

/** Fast drag check against an otherwise well-formed draft. No route search until drop. */
export function validatePlacement(draft: StudioLayout, item: Placement): LayoutIssue | null {
  if (!validPosition(item)) return problem('invalid_item', 'Invalid tile or workstation number', [item]);
  if (item.kind === 'whiteboard') return problem('fixed_item', 'Wall fixtures cannot move', [item]);
  const occupied: Occupancy = new Map();
  for (const other of [...draft.furniture, ...draft.partitions]) {
    if (other.id === item.id || other.kind === 'whiteboard') continue;
    for (const tile of occupiedTiles(other)) occupied.set(tileKey(tile), other);
  }
  return checkPosition(item, occupiedTiles(item), occupied);
}

function catalogIssues(layout: StudioLayout): LayoutIssue[] {
  const issues: LayoutIssue[] = [];
  const desks = layout.furniture.filter(i => i.kind === 'desk');
  if (desks.length !== deskCount || desks.some(d => !validPosition(d)) ||
    new Set(desks.map(d => d.deskIndex)).size !== deskCount) {
    issues.push(problem('desk_index', 'Keep six workstations with unique numbers 1–6', desks));
  }
  for (const kind of Object.keys(FURNITURE_CATALOG) as FurnitureKind[]) {
    const def = FURNITURE_CATALOG[kind];
    if (def.rule !== 'required' || kind === 'desk') continue;
    const items = layout.furniture.filter(i => i.kind === kind);
    if (items.length !== 1) issues.push(problem('required_item', 'Keep exactly one ' + def.name, items));
  }
  for (const rule of ['qa', 'sofa']) {
    if (!layout.furniture.some(i => FURNITURE_CATALOG[i.kind].rule === rule)) {
      issues.push(problem('required_item', 'Keep at least one ' + (rule === 'qa' ? 'QA bench' : 'sofa')));
    }
  }
  const boards = layout.furniture.filter(i => i.kind === 'whiteboard');
  if (boards.length !== fixed.length || fixed.some(b => !boards.some(i => i.id === b.id && tilesEqual(i, b)))) {
    issues.push(problem('fixed_item', 'Keep the original wall fixtures in place', boards));
  }
  return issues;
}

function neighbors(tile: TileCoord) {
  return CARDINAL_DIRS.map(dir => ({ col: tile.col + dir.col, row: tile.row + dir.row }));
}

/** Once every transit tile is connected, one reachable neighbor suffices for
 * a chair to serve as either endpoint. Chairs never enter the flood fill. */
function checkAccess(layout: StudioLayout, occupied: Occupancy, issues: LayoutIssue[]) {
  const owners = new Map<TileCoord, FurnitureRect>();
  const plan = createFloorplan(layout, owners);
  const unvisited = transitTiles(plan);
  function flood(start: TileCoord) {
    const queue = [start];
    unvisited.delete(tileKey(start));
    for (const current of queue) {
      for (const next of neighbors(current)) {
        if (unvisited.delete(tileKey(next))) queue.push(next);
      }
    }
    return queue;
  }
  const reachable = flood(entrance[0]);
  const reached = new Set(reachable.map(tileKey));
  const connected = (tile: TileCoord) => reached.has(tileKey(tile));
  const boundary = (tiles: TileCoord[]) => tiles.flatMap(neighbors)
    .map(t => occupied.get(tileKey(t))).filter((item): item is Placement => Boolean(item));

  // Avoid reporting every destination in the studio when the entrance is sealed.
  if (!connected(aisle[0])) {
    issues.push(problem('door_access', 'Open a route from the door to the main aisle',
      boundary(reachable), entrance, 'access'));
    return reachable;
  }

  for (const start of unvisited.values()) {
    const region = flood(start);
    issues.push(problem('isolated_floor', 'Reconnect isolated floor (' + region.length +
      (region.length === 1 ? ' tile)' : ' tiles)'), boundary(region), region, 'access'));
  }
  for (const { index, seat, visit } of plan.desks) {
    const desk = plan.furniture.find(item => item.kind === 'desk' && item.deskIndex === index)!;
    if (!neighbors(seat).some(connected)) {
      issues.push(problem('seat_access', 'Clear a path to ' + nameOf(desk) + ' chair',
        [desk, ...boundary([seat])], [seat], 'access'));
    }
    owners.set(visit, desk);
  }
  for (const [tile, owner] of owners) {
    if (connected(tile)) continue;
    const blocker = occupied.get(tileKey(tile));
    const message = blocker ? nameOf(blocker) + ' blocks access to ' + nameOf(owner)
      : 'Restore access to ' + nameOf(owner);
    issues.push(problem('activity_access', message, blocker ? [blocker, owner] : [owner], [tile], 'access'));
  }
  // Roaming points are always transit tiles, so any unreachable ones are
  // already covered by their isolated region.
  return reachable;
}

function transitTiles(plan: Floorplan) {
  const tiles = new Map<string, TileCoord>();
  for (let row = FLOOR_TOP; row < plan.rows - 1; row++) {
    for (let col = FLOOR_LEFT; col < plan.cols - 1; col++) {
      if (isTransitTile(plan, col, row)) tiles.set(tileKey({ col, row }), { col, row });
    }
  }
  return tiles;
}

export function validateLayout(layout: StudioLayout): LayoutValidation {
  if (layout?.version !== LAYOUT_VERSION || !Array.isArray(layout.furniture) || !Array.isArray(layout.partitions) ||
    layout.furniture.some(i => typeof i?.kind !== 'string' || !Object.hasOwn(FURNITURE_CATALOG, i.kind)) ||
    layout.partitions.some(i => typeof i?.kind !== 'string' || !Object.hasOwn(PARTITION_CATALOG, i.kind))) {
    return { valid: false, issues: [problem('invalid_layout', 'Unsupported layout or unknown item')], reachable: [] };
  }
  const issues = catalogIssues(layout);
  const ids = new Set<string>();
  const occupied: Occupancy = new Map();
  for (const item of [...layout.furniture, ...layout.partitions]) {
    if (typeof item.id !== 'string' || !item.id.trim() || !validPosition(item)) {
      issues.push(problem('invalid_item', 'Invalid object ID, tile or workstation number', [item]));
      continue;
    }
    if (ids.has(item.id)) issues.push(problem('duplicate_id', 'Duplicate object ID', [item]));
    ids.add(item.id);
    if (item.kind === 'whiteboard') continue;
    const tiles = occupiedTiles(item);
    const issue = checkPosition(item, tiles, occupied);
    if (issue) issues.push(issue);
    for (const tile of tiles) occupied.set(tileKey(tile), item);
  }
  const reachable = issues.length ? [] : checkAccess(layout, occupied, issues);
  return { valid: issues.length === 0, issues, reachable };
}
