import { describe, expect, it } from 'vitest';
import {
  createFloorplan,
  isTransitTile,
  isWalkable,
  tileKey,
} from '../client/simulation/floorplan.ts';
import { findPath, routeFromPosition } from '../client/simulation/pathfinding.ts';

describe('floorplan & A* pathfinding', () => {
  const floorplan = createFloorplan();

  it('marks all key interactive slots walkable and keeps pet waypoints off desk seats', () => {
    for (const desk of floorplan.desks) {
      expect(isWalkable(floorplan, desk.seat.col, desk.seat.row)).toBe(true);
      expect(isWalkable(floorplan, desk.visit.col, desk.visit.row)).toBe(true);
      // Desk furniture tile itself must be blocked
      expect(isWalkable(floorplan, desk.deskCol, desk.deskRow)).toBe(false);
    }

    for (const slot of [
      ...floorplan.planningSlots,
      ...floorplan.qaSlots,
      ...floorplan.coffeeSlots,
      ...floorplan.loungeSitSlots,
      ...floorplan.petPlaySlots,
      ...floorplan.petInteractions.map(({ standTile }) => standTile),
      ...floorplan.petSpots,
      ...floorplan.petRoamWaypoints,
    ]) {
      expect(isWalkable(floorplan, slot.col, slot.row)).toBe(true);
    }

    const seatKeys = new Set(floorplan.desks.map((d) => tileKey(d.seat)));
    for (const wp of floorplan.petRoamWaypoints) {
      expect(seatKeys.has(tileKey(wp))).toBe(false);
    }
  });

  it('finds valid collision-free cardinal paths across all divisions and lounge', () => {
    const routes = [
      [floorplan.desks[0]!.seat, floorplan.planningSlots[0]!],
      [floorplan.desks[2]!.seat, floorplan.qaSlots[0]!],
      [floorplan.planningSlots[1]!, floorplan.qaSlots[1]!],
      [floorplan.desks[4]!.seat, floorplan.coffeeSlots[0]!],
      [floorplan.qaSlots[3]!, floorplan.coffeeSlots[1]!],
      [floorplan.petSpots[0]!, floorplan.petRoamWaypoints[10]!],
    ] as const;

    for (const [start, goal] of routes) {
      const path = findPath(floorplan, start, goal);
      expect(path.length).toBeGreaterThan(0);
      expect(path[path.length - 1]).toEqual(goal);

      let prev = start;
      for (const step of path) {
        expect(isWalkable(floorplan, step.col, step.row)).toBe(true);
        const manhattan =
          Math.abs(step.col - prev.col) + Math.abs(step.row - prev.row);
        expect(manhattan).toBe(1);
        prev = step;
      }
    }
  });

  it('reserves non-overlapping footprints and leaves two continuous cross-aisle lanes', () => {
    const occupied = new Set<string>();
    const obstacles = [
      ...floorplan.furniture,
      ...floorplan.partitions.map(p => ({ ...p, height: p.length })),
    ];
    for (const { col, row, width, height } of obstacles) {
      for (let dx = 0; dx < width; dx += 1) {
        for (let dy = 0; dy < height; dy += 1) {
          const key = tileKey({ col: col + dx, row: row + dy });
          expect(occupied.has(key), key).toBe(false);
          occupied.add(key);
          expect(isWalkable(floorplan, col + dx, row + dy)).toBe(false);
        }
      }
    }
    for (let col = 1; col < floorplan.cols - 1; col++) {
      for (const row of [13, 14]) expect(isTransitTile(floorplan, col, row)).toBe(true);
    }
  });

  it('connects all open floor tiles and never routes through a desk chair', () => {
    const start = floorplan.desks[0]!.seat;
    for (let row = 0; row < floorplan.rows; row++) {
      for (let col = 0; col < floorplan.cols; col++) {
        if (!isTransitTile(floorplan, col, row)) continue;
        const path = findPath(floorplan, start, { col, row });
        expect(path.at(-1)).toEqual({ col, row });
        expect(path.every(p => isTransitTile(floorplan, p.col, p.row))).toBe(true);
      }
    }
  });

  it('connects every desk to each interaction and roaming target in both directions', () => {
    const destinations = [
      ...floorplan.desks.map(({ visit }) => visit),
      ...floorplan.planningSlots,
      ...floorplan.qaSlots,
      ...floorplan.coffeeSlots,
      ...floorplan.loungeSitSlots,
      ...floorplan.petPlaySlots,
      ...floorplan.petRoamWaypoints,
      ...floorplan.petInteractions.map(({ standTile }) => standTile),
    ];
    for (const { seat } of floorplan.desks) {
      for (const target of destinations) {
        const outbound = findPath(floorplan, seat, target);
        const inbound = findPath(floorplan, target, seat);
        expect(outbound.at(-1)).toEqual(target);
        expect(inbound.at(-1)).toEqual(seat);
        for (const path of [outbound, inbound.slice(0, -1)]) {
          expect(path.every(p => isTransitTile(floorplan, p.col, p.row))).toBe(true);
        }
      }
    }
  });

  it('completes the current axis before turning when rerouted mid-step', () => {
    const goal = { col: 11, row: 14 };
    expect(routeFromPosition(floorplan, { x: 11.35, y: 13 }, goal)).toEqual([
      { col: 11, row: 13 }, goal,
    ]);
    expect(routeFromPosition(floorplan, { x: 11, y: 13.8 }, goal)).toEqual([goal]);
  });

  it('returns empty path when already at goal and recovers from blocked endpoints', () => {
    const seat = floorplan.desks[1]!.seat;
    expect(findPath(floorplan, seat, seat)).toEqual([]);

    // Passing a blocked wall/furniture tile snaps safely to nearest walkable
    const path = findPath(floorplan, { col: 0, row: 0 }, floorplan.qaSlots[0]!);
    expect(path.length).toBeGreaterThan(0);
    expect(path[path.length - 1]).toEqual(floorplan.qaSlots[0]);
  });
});
