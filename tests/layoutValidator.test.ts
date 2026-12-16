import { describe, expect, it } from 'vitest';
import { createEditor, drop, removeSelected } from '../client/editor/layoutEditor.ts';
import { findPath } from '../client/simulation/pathfinding.ts';
import { createDefaultLayout } from '../shared/defaultLayout.ts';
import { createFloorplan } from '../shared/layoutBuilder.ts';
import { CORRIDOR, DOOR, coveredTiles, isTransitTile, tileKey } from '../shared/layoutGrid.ts';
import type { StudioLayout } from '../shared/layoutSchema.ts';
import { validateLayout, validatePlacement } from '../shared/layoutValidator.ts';

function plant(col: number, row: number) {
  return { kind: 'plant' as const, id: 'plant-' + col + '-' + row, col, row };
}

function codes(draft: StudioLayout) {
  return validateLayout(draft).issues.map(i => i.code);
}

describe('shared layout validation', () => {
  it('connects the door, the full cross-aisle and every transit tile without stepping on seats', () => {
    const draft = createDefaultLayout();
    const result = validateLayout(draft);
    expect(result.valid).toBe(true);
    expect(result.issues).toEqual([]);
    const tiles = new Set(result.reachable.map(tileKey));
    for (const tile of [...coveredTiles(DOOR), ...coveredTiles(CORRIDOR)]) {
      expect(tiles.has(tileKey(tile))).toBe(true);
    }
    const plan = createFloorplan(draft);
    for (let row = 0; row < plan.rows; row++) {
      for (let col = 0; col < plan.cols; col++) {
        expect(tiles.has(tileKey({ col, row }))).toBe(isTransitTile(plan, col, row));
      }
    }
  });

  it('rejects a desk across the doorway, both aisle rows and chairs protruding into the aisle', () => {
    const draft = createDefaultLayout();
    const desk = draft.furniture.find(i => i.kind === 'desk')!;
    const moved = { ...desk, col: 11, row: 5 };
    expect(validatePlacement(draft, moved)).toMatchObject({
      code: 'door', severity: 'error', objectIds: [desk.id], tiles: coveredTiles(DOOR),
    });
    for (const row of [13, 14]) expect(validatePlacement(draft, plant(1, row))?.code).toBe('corridor');
    expect(validatePlacement(draft, { ...desk, row: 12 })).toMatchObject({
      code: 'corridor', tiles: [{ col: 14, row: 13 }],
    });
    Object.assign(desk, moved);
    expect(codes(draft)).toContain('door');
  });

  it('distinguishes the old footprint from another desk chair or a fractional divider', () => {
    const draft = createDefaultLayout();
    const desk = draft.furniture.find(i => i.kind === 'desk')!;
    expect(validatePlacement(draft, { ...desk, col: 14 })).toBeNull();
    expect(validatePlacement(draft, { id: '', kind: 'couch', col: 12, row: 7 }))
      .toMatchObject({ code: 'overlap', objectIds: ['desk-0'], tiles: [{ col: 14, row: 7 }] });
    expect(validatePlacement(draft, plant(10, 9))?.objectIds).toContain('planning-divider');
    expect(validatePlacement(draft, { ...desk, row: 24 })?.code).toBe('outside');
  });

  it('rejects an enclosed entrance even with both door tiles and the aisle unoccupied', () => {
    const draft = createDefaultLayout();
    draft.furniture.push(plant(11, 6), plant(12, 6), plant(13, 5));
    expect(validateLayout(draft).issues).toMatchObject([{ code: 'door_access', severity: 'access' }]);
    draft.furniture.pop();
    expect(validateLayout(draft).valid).toBe(true);
  });

  it('reports each isolated region with its boundary and clears the problem after reopening it', () => {
    const draft = createDefaultLayout();
    const partition = draft.partitions.find(p => p.kind === 'low_short')!;
    Object.assign(partition, { col: 10, row: 23 });
    draft.furniture.push(plant(9, 24), plant(15, 24));
    const result = validateLayout(draft);
    expect(result.valid).toBe(false);
    const region = result.issues.find(i => i.code === 'isolated_floor')!;
    expect(region.tiles).toHaveLength(5);
    expect(region.objectIds).toContain(partition.id);
    expect(region.severity).toBe('access');
    draft.furniture.pop();
    expect(validateLayout(draft).valid).toBe(true);
  });

  it('rejects isolated seats and does not treat them as a shortcut to the other side', () => {
    const draft = createDefaultLayout();
    draft.furniture.push(plant(13, 7), plant(15, 7), plant(14, 8));
    expect(codes(draft)).toContain('seat_access');
    draft.furniture.pop();
    expect(validateLayout(draft).valid).toBe(true);
    draft.furniture.push(plant(13, 8), plant(15, 8), plant(14, 9));
    const result = validateLayout(draft);
    expect(result.issues.find(i => i.code === 'isolated_floor')?.tiles).toContainEqual({ col: 14, row: 8 });
  });

  it.each([
    ['desk-0', 16, 7], ['plan-table', 6, 7], ['wb-1', 3, 5], ['qa-bench-1', 30, 7],
    ['server-rack', 34, 7], ['coffee-bar', 4, 18], ['guest-sofa', 22, 18],
    ['cat-tree', 32, 18], ['pet-bed', 29, 20], ['pet-toys', 32, 23],
  ] as const)('tracks the prop and exact blocked interaction for %s', (id, col, row) => {
    const draft = createDefaultLayout();
    const blocker = plant(col, row);
    draft.furniture.push(blocker);
    expect(validateLayout(draft).issues).toContainEqual(expect.objectContaining({
      code: 'activity_access', severity: 'access', objectIds: [blocker.id, id], tiles: [{ col, row }],
    }));
  });

  it('accepts an orange edit in the draft, then rechecks the repaired layout and actual return routes', () => {
    const state = createEditor(createFloorplan());
    const blocked = drop(state, { ...plant(4, 18), id: '' });
    expect(blocked).not.toBe(state);
    expect(validateLayout(blocked.draft).valid).toBe(false);
    const moved = drop(blocked, { ...blocked.draft.furniture.at(-1)!, col: 11, row: 12 });
    expect(validateLayout(moved.draft).valid).toBe(true);
    expect(validateLayout(removeSelected(blocked).draft).valid).toBe(true);
    const plan = createFloorplan(moved.draft);
    const targets = [...plan.desks.map(d => d.visit), ...plan.planningSlots, ...plan.qaSlots,
      ...plan.coffeeSlots, ...plan.loungeSitSlots, ...plan.petPlaySlots, ...plan.petRoamWaypoints,
      ...plan.petInteractions.map(i => i.standTile)];
    for (const { seat } of plan.desks) {
      for (const target of targets) {
        expect(findPath(plan, seat, target).at(-1)).toEqual(target);
        expect(findPath(plan, target, seat).at(-1)).toEqual(seat);
      }
    }
  });

  it('rebuilds the targets when optional members of required groups are removed', () => {
    const draft = createDefaultLayout();
    draft.furniture = draft.furniture.filter(i => !['guest-sofa', 'qa-bench-1', 'server-rack'].includes(i.id));
    expect(validateLayout(draft).valid).toBe(true);
    const plan = createFloorplan(draft);
    expect(plan.qaSlots).toHaveLength(2);
    expect(plan.loungeSitSlots).toHaveLength(2);
    draft.furniture = draft.furniture.filter(i => i.kind !== 'couch' && i.kind !== 'qa_bench');
    expect(codes(draft)).toEqual(['required_item', 'required_item']);
  });

  it('retains the owner of an activity point that falls beyond the floor', () => {
    const draft = createDefaultLayout();
    const sofa = draft.furniture.find(i => i.kind === 'blue_sofa')!;
    Object.assign(sofa, { col: 12, row: 23 });
    expect(validateLayout(draft).issues).toContainEqual(expect.objectContaining({
      code: 'activity_access', objectIds: [sofa.id], tiles: [{ col: 13, row: 25 }],
    }));
  });

  it('rejects fractional grid positions, changed wall fixtures and unknown catalog entries', () => {
    const draft = createDefaultLayout();
    draft.furniture.push(plant(12.5, 12));
    draft.furniture[0].col++;
    expect(codes(draft)).toEqual(['fixed_item', 'invalid_item']);
    Object.assign(draft.partitions[0], { kind: 'unknown' });
    expect(codes(draft)).toEqual(['invalid_layout']);
  });

  it('checks required furniture, unique IDs and workstation indices before compiling', () => {
    const draft = createDefaultLayout();
    const desks = draft.furniture.filter(i => i.kind === 'desk');
    for (const index of [1, -1, 6, 0.5, undefined]) {
      desks[0].deskIndex = index;
      expect(codes(draft)).toContain('desk_index');
    }
    desks[0].deskIndex = 0;
    draft.partitions[0].id = desks[0].id;
    expect(codes(draft)).toContain('duplicate_id');
    for (const kind of ['desk', 'coffee_bar', 'planning_table', 'qa_led_pillar', 'pet_bed', 'cat_tree', 'pet_bowls', 'pet_toys']) {
      const layout = createDefaultLayout();
      layout.furniture.splice(layout.furniture.findIndex(i => i.kind === kind), 1);
      expect(codes(layout)).toContain(kind === 'desk' ? 'desk_index' : 'required_item');
    }
  });
});
