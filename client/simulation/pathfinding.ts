import {
  CARDINAL_DIRS,
  getNearestWalkable,
  isTransitTile,
  tilesEqual,
  type Floorplan,
  type TileCoord,
} from './floorplan.ts';

interface HeapNode {
  index: number;
  f: number;
}

class MinHeap {
  private readonly data: HeapNode[] = [];

  public get size(): number {
    return this.data.length;
  }

  public push(node: HeapNode): void {
    this.data.push(node);
    this.bubbleUp(this.data.length - 1);
  }

  public pop(): HeapNode | undefined {
    if (this.data.length === 0) {
      return undefined;
    }
    const top = this.data[0]!;
    const last = this.data.pop()!;
    if (this.data.length > 0) {
      this.data[0] = last;
      this.bubbleDown(0);
    }
    return top;
  }

  private bubbleUp(idx: number): void {
    let i = idx;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.data[i]!.f >= this.data[parent]!.f) {
        break;
      }
      const tmp = this.data[i]!;
      this.data[i] = this.data[parent]!;
      this.data[parent] = tmp;
      i = parent;
    }
  }

  private bubbleDown(idx: number): void {
    let i = idx;
    const len = this.data.length;
    while (true) {
      const left = i * 2 + 1;
      const right = left + 1;
      let smallest = i;
      if (left < len && this.data[left]!.f < this.data[smallest]!.f) {
        smallest = left;
      }
      if (right < len && this.data[right]!.f < this.data[smallest]!.f) {
        smallest = right;
      }
      if (smallest === i) {
        break;
      }
      const tmp = this.data[i]!;
      this.data[i] = this.data[smallest]!;
      this.data[smallest] = tmp;
      i = smallest;
    }
  }
}

/**
 * 4-directional grid A* pathfinder over walkable studio tiles.
 * Returns the step-by-step path excluding `start` and ending at `goal`.
 */
export function findPath(
  floorplan: Floorplan,
  rawStart: TileCoord,
  rawGoal: TileCoord,
): TileCoord[] {
  const start = getNearestWalkable(floorplan, rawStart);
  const goal = getNearestWalkable(floorplan, rawGoal);

  if (tilesEqual(start, goal)) {
    return [];
  }

  const cols = floorplan.cols;
  const total = cols * floorplan.rows;
  const toIndex = (col: number, row: number) => row * cols + col;
  const startIdx = toIndex(start.col, start.row);
  const goalIdx = toIndex(goal.col, goal.row);

  const gScore = new Int32Array(total).fill(0x3fffffff);
  const cameFrom = new Int32Array(total).fill(-1);
  const closed = new Uint8Array(total);

  const heuristic = (col: number, row: number) =>
    Math.abs(col - goal.col) + Math.abs(row - goal.row);

  const open = new MinHeap();
  gScore[startIdx] = 0;
  open.push({ index: startIdx, f: heuristic(start.col, start.row) });

  while (open.size > 0) {
    const current = open.pop()!;
    const currIdx = current.index;

    if (closed[currIdx] === 1) {
      continue;
    }
    closed[currIdx] = 1;

    if (currIdx === goalIdx) {
      const reversed: TileCoord[] = [];
      let cursor = currIdx;
      while (cursor !== -1 && cursor !== startIdx) {
        const row = Math.floor(cursor / cols);
        const col = cursor % cols;
        reversed.push({ col, row });
        cursor = cameFrom[cursor]!;
      }
      reversed.reverse();
      return reversed;
    }

    const currRow = Math.floor(currIdx / cols);
    const currCol = currIdx % cols;
    const nextG = gScore[currIdx]! + 1;

    for (const dir of CARDINAL_DIRS) {
      const nCol = currCol + dir.col;
      const nRow = currRow + dir.row;
      if ((nCol !== goal.col || nRow !== goal.row) && !isTransitTile(floorplan, nCol, nRow)) {
        continue;
      }
      const nIdx = toIndex(nCol, nRow);
      if (closed[nIdx] === 1) {
        continue;
      }
      if (nextG < gScore[nIdx]!) {
        cameFrom[nIdx] = currIdx;
        gScore[nIdx] = nextG;
        open.push({ index: nIdx, f: nextG + heuristic(nCol, nRow) });
      }
    }
  }

  return [];
}

/** Finish the current axis before turning when a new event interrupts a step. */
export function routeFromPosition(
  floorplan: Floorplan,
  { x, y }: { x: number; y: number },
  goal: TileCoord,
): TileCoord[] {
  const start = { col: Math.round(x), row: Math.round(y) };
  const path = findPath(floorplan, start, goal);
  const first = path[0] ?? start;
  if (first.col !== x && first.row !== y) path.unshift(start);
  else if (!path.length && (start.col !== x || start.row !== y)) path.push(start);
  return path;
}
