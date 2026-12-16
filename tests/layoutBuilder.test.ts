import { describe, expect, it } from 'vitest';
import { createRoomIso, simTileToLocal } from '../client/renderer/isometric.ts';
import { resolveLayoutEffects } from '../client/renderer/layoutEffects.ts';
import { createDefaultLayout } from '../shared/defaultLayout.ts';
import { FURNITURE_CATALOG } from '../shared/furnitureCatalog.ts';
import { createFloorplan } from '../shared/layoutBuilder.ts';
import { isTransitTile, isWalkable, tileKey } from '../shared/layoutGrid.ts';
import type { StudioLayout } from '../shared/layoutSchema.ts';
import baseline from './fixtures/defaultFloorplan.json';

function move(layout: StudioLayout, id: string, col: number, row: number) {
  const item = layout.furniture.find(entry => entry.id === id)!;
  Object.assign(item, { col, row });
}

describe('shared studio layout', () => {
  it('matches the default geometry, grid, desks and interaction points', () => {
    const plan = createFloorplan();
    const {
      cafeSlots: _cafe,
      hydrateSlots: _hydrate,
      printSlots: _print,
      readSlots: _read,
      supplySlots: _supply,
      chillSlots: _chill,
      qaBeaconSlots: _qaBeacon,
      chairSitSlots: _chairSit,
      ...corePlan
    } = plan;
    expect({
      ...corePlan,
      walkable: plan.walkable.map(row => row.map(open => open ? '.' : '#').join('')),
      partitions: plan.partitions.map(({ col, row, width, length, height, glass }) =>
        ({ col, row, width, length, height, glass })),
    }).toEqual(baseline);
    expect(plan.furniture.filter(item => item.kind !== 'whiteboard')).toHaveLength(48);
    expect(new Set(plan.partitions.map(p => p.id)).size).toBe(5);
    expect(plan.desks).toHaveLength(6);
  });

  it('round-trips placement data independently of dimensions and the live room', () => {
    const original = createDefaultLayout();
    const draft: StudioLayout = JSON.parse(JSON.stringify(original));
    const plan = createFloorplan(draft);
    expect(plan).toEqual(createFloorplan());
    expect(draft.furniture.every(item => !('width' in item))).toBe(true);
    expect(draft.partitions.every(item => !('length' in item))).toBe(true);
    expect(plan.furniture.every(item => item.kind in FURNITURE_CATALOG)).toBe(true);
    move(draft, 'desk-0', 5, 6);
    draft.partitions[0]!.col = 11;
    expect(plan).toEqual(createFloorplan());
    expect(original).toEqual(createDefaultLayout());
    expect(createFloorplan(draft).walkable[5]![11]).toBe(false);
  });

  it('rejects duplicate object IDs and unsupported layout versions', () => {
    const draft = createDefaultLayout();
    const future = JSON.parse(JSON.stringify({ ...draft, version: 99 }));
    expect(() => createFloorplan(future)).toThrow(/version/);
    draft.partitions[0]!.id = draft.furniture[0]!.id;
    expect(() => createFloorplan(draft)).toThrow(/duplicate/);
  });

  it('moves the coffee footprint, standing positions, steam and lamp together', () => {
    const layout = createDefaultLayout();
    move(layout, 'coffee-bar', 2, 17);
    const plan = createFloorplan(layout);
    expect(isWalkable(plan, 7, 16)).toBe(true);
    expect(isWalkable(plan, 2, 18)).toBe(false);
    expect(plan.coffeeSlots).toEqual([
      { col: 3, row: 19 }, { col: 5, row: 19 }, { col: 7, row: 18 }, { col: 1, row: 18 },
    ]);
    const iso = createRoomIso();
    const { dc, dr } = simTileToLocal(2, 17);
    const effects = resolveLayoutEffects(plan, iso);
    expect(effects.steam).toEqual(iso.pt(dc + 0.82, dr + 0.95, 25));
    expect(effects.lamps.find(l => l.id === 'coffee-bar')).toMatchObject(iso.pt(dc + 2.5, dr + 0.8, 16));
  });

  it('preserves desk ownership and regenerates its seat and visitor tile after reordering', () => {
    const layout = createDefaultLayout();
    layout.furniture.reverse();
    move(layout, 'desk-4', 18, 10);
    const plan = createFloorplan(layout);
    expect(plan.desks[4]).toEqual({
      index: 4, deskCol: 18, deskRow: 10,
      seat: { col: 19, row: 11 }, visit: { col: 21, row: 11 },
    });
    expect(isTransitTile(plan, 19, 11)).toBe(false);
    expect(isTransitTile(plan, 20, 11)).toBe(true);
  });

  it('anchors activity slots to their own table, bench, sofa and pet equipment', () => {
    const layout = createDefaultLayout();
    move(layout, 'plan-table', 4, 7);
    move(layout, 'qa-bench-2', 30, 10);
    move(layout, 'couch', 21, 22);
    move(layout, 'cat-tree', 34, 17);
    const plan = createFloorplan(layout);
    expect(plan.planningSlots).toContainEqual({ col: 6, row: 6 });
    expect(plan.qaSlots).toContainEqual({ col: 30, row: 11 });
    expect(plan.loungeSitSlots).toContainEqual({ col: 22, row: 21 });
    expect(plan.petInteractions.find(s => s.id === 'cat-tree')).toMatchObject({
      furnitureTile: { col: 34, row: 17 }, standTile: { col: 34, row: 18 },
    });
    expect(plan.petPlaySlots).toContainEqual({ col: 33, row: 19 });
  });

  it('moves obstructed roaming targets to distinct open tiles without using chairs', () => {
    const layout = createDefaultLayout();
    layout.furniture.push({ id: 'extra-plant', kind: 'plant', col: 2, row: 9 });
    move(layout, 'desk-0', 16, 8);
    const plan = createFloorplan(layout);
    const points = plan.petRoamWaypoints;
    expect(points).toHaveLength(baseline.petRoamWaypoints.length);
    expect(new Set(points.map(tileKey)).size).toBe(points.length);
    expect(points.every(p => isTransitTile(plan, p.col, p.row))).toBe(true);
    expect(createFloorplan(layout).petRoamWaypoints).toEqual(points);
  });

  it('omits effects and seating slots for deleted optional objects', () => {
    const layout = createDefaultLayout();
    layout.furniture = layout.furniture.filter(item =>
      !['lava-lamp', 'guest-desk', 'guest-sofa'].includes(item.id));
    const plan = createFloorplan(layout);
    const effects = resolveLayoutEffects(plan, createRoomIso());
    expect(effects.lavaGlows).toHaveLength(0);
    expect(effects.lamps.map(l => l.id)).not.toContain('guest-desk');
    expect(effects.lamps).toHaveLength(4);
    expect(plan.loungeSitSlots).toEqual([{ col: 22, row: 20 }, { col: 24, row: 20 }]);
  });

  it('gives each newly placed lamp and guest workstation its own light', () => {
    const layout = createDefaultLayout();
    layout.furniture.push({ kind: 'lava_lamp', id: 'other-lamp', col: 11, row: 12 },
      { kind: 'drawer_desk', id: 'other-desk', col: 1, row: 23 });
    const iso = createRoomIso();
    const effects = resolveLayoutEffects(createFloorplan(layout), iso);
    expect(effects.lavaGlows).toHaveLength(2);
    expect(effects.lavaGlows[1]).toEqual(iso.pt(10.5, 7.5, 13));
    expect(effects.lamps.at(-1)).toMatchObject({ id: 'other-desk', ...iso.pt(1.5, 18.8, 16) });
  });

  it('derives walkable optional furniture interaction slots and drops them if optional props are deleted', () => {
    const plan = createFloorplan(createDefaultLayout());
    for (const slots of [
      plan.cafeSlots,
      plan.hydrateSlots,
      plan.printSlots,
      plan.readSlots,
      plan.supplySlots,
      plan.chillSlots,
      plan.qaBeaconSlots,
      plan.chairSitSlots,
    ]) {
      expect(slots.length).toBeGreaterThan(0);
      expect(slots.every(t => isTransitTile(plan, t.col, t.row))).toBe(true);
    }
    expect(plan.chairSitSlots.map(s => s.chairId).sort()).toEqual([
      'guest-chair', 'plan-left', 'plan-right', 'stool-a', 'stool-b',
    ]);
    for (const chairId of ['stool-a', 'stool-b']) {
      const slot = plan.chairSitSlots.find(s => s.chairId === chairId)!;
      expect(slot.kind).toBe('cafe_chair');
      expect(plan.cafeSlots).toContainEqual({ col: slot.col, row: slot.row });
    }

    const stripped = createDefaultLayout();
    stripped.furniture = stripped.furniture.filter(item =>
      ![
        'water_cooler', 'beverage_fridge', 'photocopier', 'drawer_desk',
        'cafe_table', 'cafe_chair', 'coffee_table', 'boxes', 'lava_lamp', 'coral_chair', 'blue_swivel_chair',
      ].includes(item.kind));
    const strippedPlan = createFloorplan(stripped);
    expect(strippedPlan.hydrateSlots).toHaveLength(0);
    expect(strippedPlan.printSlots).toHaveLength(0);
    expect(strippedPlan.cafeSlots).toHaveLength(0);
    expect(strippedPlan.supplySlots).toHaveLength(0);
    expect(strippedPlan.chillSlots).toHaveLength(0);
    expect(strippedPlan.chairSitSlots).toHaveLength(0);
  });

  it('rotates coffee steam and night lamp effect anchors when furniture is rotated', () => {
    const layout = createDefaultLayout();
    const coffee = layout.furniture.find(item => item.id === 'coffee-bar')!;
    coffee.facing = 'west';
    const desk0 = layout.furniture.find(item => item.id === 'desk-0')!;
    desk0.facing = 'west';
    const guestDesk = layout.furniture.find(item => item.id === 'guest-desk')!;
    guestDesk.facing = 'east';

    const iso = createRoomIso();
    const defaultEffects = resolveLayoutEffects(createFloorplan(), iso);
    const rotatedEffects = resolveLayoutEffects(createFloorplan(layout), iso);

    expect(rotatedEffects.steam).not.toEqual(defaultEffects.steam);
    expect(rotatedEffects.lamps.find(l => l.id === 'coffee-bar')).not.toEqual(
      defaultEffects.lamps.find(l => l.id === 'coffee-bar'),
    );
    expect(rotatedEffects.lamps.find(l => l.id === 'desk-0')).not.toEqual(
      defaultEffects.lamps.find(l => l.id === 'desk-0'),
    );
    expect(rotatedEffects.lamps.find(l => l.id === 'guest-desk')).not.toEqual(
      defaultEffects.lamps.find(l => l.id === 'guest-desk'),
    );
  });
});
