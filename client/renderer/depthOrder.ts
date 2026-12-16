import type { TileCoord } from '../simulation/floorplan.ts';

export interface Footprint extends TileCoord {
  width: number;
  height: number;
}

export function feet(x: number, y: number): Footprint {
  return { col: x + 0.2, row: y + 0.2, width: 0.6, height: 0.6 };
}

// A long divider can be behind a walker even when its midpoint is nearer
// the camera. Compare edges on both axes, ignoring diagonally separated
// objects where one axis places A in front of B and the other behind it.
function behind(a: Footprint, b: Footprint): boolean {
  if (b.col + b.width <= a.col || b.row + b.height <= a.row) return false;
  return a.col + a.width <= b.col || a.row + a.height <= b.row;
}

export interface DrawItem {
  bounds: Footprint;
  draw: () => void;
}

function center({ bounds: b }: DrawItem): number {
  return b.col + b.row + (b.width + b.height) / 2;
}

export function drawInDepthOrder(items: DrawItem[]): void {
  items.sort((a, b) => center(a) - center(b));
  const visited = new Set<DrawItem>();
  function visit(item: DrawItem): void {
    visited.add(item);
    for (const other of items) {
      if (!visited.has(other) && behind(other.bounds, item.bounds)) visit(other);
    }
    item.draw();
  }
  for (const item of items) {
    if (!visited.has(item)) visit(item);
  }
}
