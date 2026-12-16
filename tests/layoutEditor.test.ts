import { describe, expect, it } from 'vitest';
import {
  addPreview, canRemove, canRotate, createEditor, drop, duplicateSelected, footprints, isDirty, movePreview,
  placementError, removeSelected, resetDraft, rotateAdding, rotateSelected,
} from '../client/editor/layoutEditor.ts';
import { redo, undo } from '../client/editor/editorHistory.ts';
import { createRoomIso, screenToTile } from '../client/renderer/isometric.ts';
import { createDefaultLayout } from '../shared/defaultLayout.ts';
import { FURNITURE_CATALOG, PARTITION_CATALOG } from '../shared/furnitureCatalog.ts';
import { createFloorplan } from '../shared/layoutBuilder.ts';
import { FLOOR_LEFT, FLOOR_TOP } from '../shared/layoutSchema.ts';
import { validateLayout } from '../shared/layoutValidator.ts';

const editor = () => createEditor(createFloorplan());

describe('Layout draft', () => {
  it.each([0.65, 1, 1.75, 3])('preserves the grab point at %sx zoom with a room offset', zoom => {
    const iso = createRoomIso();
    const camera = { x: -134, y: 75, zoom };
    const offset = { x: 732, y: 460 };
    const item = editor().draft.furniture.find(f => f.kind === 'binder_cabinet')!;
    const tileAtTop = (col: number, row: number) => {
      const point = iso.pt(col - FLOOR_LEFT + 1, row - FLOOR_TOP, 25);
      return screenToTile({
        x: camera.x + (point.x + offset.x) * zoom,
        y: camera.y + (point.y + offset.y) * zoom,
      }, camera, iso, offset);
    };
    const start = tileAtTop(item.col, item.row);
    const drag = { type: 'move', start, item } as const;
    expect(movePreview(drag, start)).toEqual(item);
    expect(movePreview(drag, tileAtTop(11, 14))).toEqual({ ...item, col: 11, row: 14 });
  });

  it('copies only placement data and resets without changing the live floorplan', () => {
    const live = createFloorplan();
    const state = createEditor(live);
    expect(state.draft).toEqual(createDefaultLayout());
    const desk = state.draft.furniture.find(f => f.id === 'desk-0')!;
    const moved = drop(state, { ...desk, col: 14 });
    expect(isDirty(moved)).toBe(true);
    expect(footprints(moved.draft.furniture.find(f => f.id === desk.id)!)).toEqual([
      { col: 14, row: 6, width: 3, height: 1 },
      { col: 15, row: 7, width: 1, height: 1 },
    ]);
    expect(createFloorplan(moved.draft).desks[0].index).toBe(0);
    expect(live.desks[0].seat).toEqual({ col: 14, row: 7 });
    expect(isDirty(resetDraft(moved))).toBe(false);
    expect(isDirty(drop(moved, desk))).toBe(false);
  });

  it('moves a fixed-size divider and blocks occupied tiles, seats and off-floor drops', () => {
    const state = editor();
    const divider = state.draft.partitions[0];
    expect(drop(state, { ...divider, col: 11 })).toBe(state); // Doorway
    const moved = drop(state, { ...divider, col: 11, row: 6 });
    expect(moved.draft.partitions[0]).toEqual({ ...divider, col: 11, row: 6 });
    expect(footprints(moved.draft.partitions[0])).toMatchObject([{ width: 1, height: 5 }]);
    for (const def of Object.values(PARTITION_CATALOG)) {
      expect(Number.isInteger(def.width) && def.width > 0).toBe(true);
      expect(Number.isInteger(def.length) && def.length > 0).toBe(true);
    }
    expect(drop(moved, { ...divider, col: 9 })).toBe(moved);
    const plant = addPreview('plant', { col: 11.5, row: 6.5 });
    expect(placementError(moved.draft, plant)).toContain('Glass partition');
    expect(placementError(moved.draft, { ...plant, col: 14, row: 7 })).toContain('workstation');
    expect(drop(moved, { ...plant, row: 4 })).toBe(moved);
    expect(drop(moved, { ...plant, col: 37 })).toBe(moved);
    expect(drop(moved, { ...divider, row: 21 })).toBe(moved);
  });

  it('adds separate optional items and clears dirty status after removing both', () => {
    const state = editor();
    const first = drop(state, addPreview('plant', { col: 11.2, row: 12.3 }));
    const second = drop(first, addPreview('plant', { col: 12.7, row: 12.6 }));
    expect(second.selectedId).toBeTruthy();
    expect(second.selectedId).not.toBe(first.selectedId);
    expect(second.draft.furniture.at(-1)).toMatchObject({ col: 12, row: 12 });
    const removed = removeSelected(second);
    expect(removed.draft).toEqual(first.draft);
    expect(isDirty(removeSelected({ ...removed, selectedId: first.selectedId }))).toBe(false);
  });

  it('keeps required items, partitions and the last QA bench or sofa', () => {
    const state = editor();
    for (const id of ['desk-1', 'planning-divider', 'wb-1', 'coffee-bar', 'pet-bed']) {
      const selected = { ...state, selectedId: id };
      expect(removeSelected(selected)).toBe(selected);
    }
    expect(drop(state, { kind: 'desk', id: '', deskIndex: 1, col: 1, row: 11 })).toBe(state);
    for (const [id, remaining] of [['qa-bench-1', 'qa-bench-2'], ['guest-sofa', 'couch']]) {
      const next = removeSelected({ ...state, selectedId: id });
      expect(next.draft.furniture).toHaveLength(state.draft.furniture.length - 1);
      expect(canRemove(next.draft, next.draft.furniture.find(f => f.id === remaining)!)).toBe(false);
    }
  });
});

describe('Editor history', () => {
  it('undoes and redoes a whole session one completed edit at a time', () => {
    const start = { ...editor(), selectedId: 'plan-left' };
    const chair = start.draft.furniture.find(item => item.id === start.selectedId)!;
    const drag = { type: 'move', start: chair, item: chair } as const;
    for (let col = 3; col > 0; col -= 0.25) movePreview(drag, { col, row: 9 });
    const moved = drop(start, movePreview(drag, { col: 2, row: 9 }));
    expect(moved.past).toHaveLength(1);
    const rotated = rotateSelected(moved);
    const copying = duplicateSelected(rotated);
    expect(copying.past).toBe(rotated.past);
    expect(copying.adding).toEqual({ kind: 'coral_chair', facing: 'south' });
    const { kind, facing } = copying.adding!;
    const preview = addPreview(kind, { col: 3.5, row: 9.5 }, facing);
    expect(preview.id).toBe('');
    expect(drop(copying, { ...preview, col: 2 })).toBe(copying);
    const copied = drop(copying, preview);
    expect(copied.selectedId).not.toBe(chair.id);
    expect(copied.draft.furniture.at(-1)).toEqual({ ...preview, id: copied.selectedId });
    const removed = removeSelected(copied);
    const added = drop(removed, addPreview('plant', { col: 11.5, row: 12.5 }));
    const reset = resetDraft(added);
    const steps = [start, moved, rotated, copied, removed, added, reset];
    expect(reset.past).toHaveLength(steps.length - 1);
    let current = reset;
    for (const expected of steps.slice(0, -1).reverse()) {
      current = undo(current);
      expect(current.draft).toEqual(expected.draft);
      expect(current.selectedId).toBe(expected.selectedId);
      expect(current.adding).toBeNull();
    }
    expect(isDirty(current)).toBe(false);
    expect(undo(current)).toBe(current);
    for (const expected of steps.slice(1)) {
      current = redo(current);
      expect(current.draft).toEqual(expected.draft);
      expect(current.selectedId).toBe(expected.selectedId);
    }
    expect(redo(current)).toBe(current);
  });

  it('keeps redo through clicks, rejected drops and unchanged resets until a new edit', () => {
    const state = editor();
    const divider = state.draft.partitions[0];
    const moved = drop(state, { ...divider, col: 11, row: 6 });
    const restored = undo(moved);
    const clicked = drop(restored, divider);
    const rejected = drop(clicked, { ...divider, col: 11 });
    const unchanged = resetDraft(rejected);
    expect(unchanged.past).toHaveLength(0);
    expect(redo(unchanged).draft).toEqual(moved.draft);
    const branch = drop(unchanged, addPreview('plant', { col: 11.5, row: 12.5 }));
    expect(branch.future).toHaveLength(0);
    expect(redo(branch)).toBe(branch);
  });

  it('uses the saved layout as the undo baseline and starts a new history on reload', () => {
    const custom = createDefaultLayout();
    custom.furniture.find(item => item.id === 'plan-left')!.col = 2;
    const start = createEditor(createFloorplan(custom));
    const reset = resetDraft(start);
    expect(isDirty(reset)).toBe(true);
    expect(undo(reset).draft).toEqual(custom);
    expect(isDirty(undo(reset))).toBe(false);
    const loaded = createEditor(createFloorplan(reset.draft));
    expect(undo(loaded)).toBe(loaded);
    expect(redo(loaded)).toBe(loaded);
  });

  it('rotates clockwise from the default direction, preserving geometry and accessibility', () => {
    const custom = createDefaultLayout();
    const chair = custom.furniture.find(item => item.id === 'plan-left')!;
    delete chair.facing;
    let state = createEditor(createFloorplan(custom));
    state.selectedId = chair.id;
    const original = validateLayout(state.draft);
    for (const facing of ['west', 'north', 'east', 'south']) {
      state = rotateSelected(state);
      const current = state.draft.furniture.find(item => item.id === chair.id)!;
      expect(current).toEqual({ ...chair, facing });
      expect(footprints(current)).toEqual(footprints(chair));
      expect(validateLayout(state.draft)).toEqual(original);
    }
    expect(isDirty(state)).toBe(false);
    expect(state.past).toHaveLength(4);
  });

  it('blocks restricted copies and fixed/partition rotations without creating history', () => {
    for (const selectedId of ['desk-1', 'planning-divider', 'wb-1', 'coffee-bar', 'pet-bed', null]) {
      const state = { ...editor(), selectedId };
      expect(duplicateSelected(state)).toBe(state);
    }
    for (const selectedId of ['planning-divider', 'wb-1', null]) {
      const state = { ...editor(), selectedId };
      expect(rotateSelected(state)).toBe(state);
    }
    for (const selectedId of ['qa-bench-1', 'guest-sofa', 'plan-plant']) {
      const state = { ...editor(), selectedId };
      expect(duplicateSelected(state).adding).toBeTruthy();
    }
  });

  it('rotates all non-fixed furniture, swaps rectangular footprints, rotates desk seats, and rotates adding previews', () => {
    for (const def of Object.values(FURNITURE_CATALOG)) {
      if (def.rule === 'fixed') {
        expect(def.rotatable).toBeFalsy();
      } else {
        expect(def.rotatable).toBe(true);
      }
    }

    // Rotate a 3x1 developer workstation clockwise -> 1x3 with rotated chair seat
    const initialDeskState = { ...editor(), selectedId: 'desk-1' };
    const deskBefore = initialDeskState.draft.furniture.find(f => f.id === 'desk-1')!;
    expect(canRotate(deskBefore)).toBe(true);
    const rotatedDeskState = rotateSelected(initialDeskState);
    const deskWest = rotatedDeskState.draft.furniture.find(f => f.id === 'desk-1')!;
    expect(deskWest.facing).toBe('west');
    expect(footprints(deskWest)[0]).toMatchObject({ width: 1, height: 3 });
    expect(createFloorplan(rotatedDeskState.draft).desks[1]!.seat).toEqual({
      col: deskWest.col - 1,
      row: deskWest.row + 1,
    });

    // Rotate a 1x1 plant & a 2x1 pet bed
    const plantState = rotateSelected({ ...editor(), selectedId: 'plan-plant' });
    expect(plantState.draft.furniture.find(f => f.id === 'plan-plant')!.facing).toBe('west');

    const treeState = rotateSelected({ ...editor(), selectedId: 'cat-tree' });
    const treeWest = treeState.draft.furniture.find(f => f.id === 'cat-tree')!;
    expect(treeWest.facing).toBe('west');
    expect(footprints(treeWest)[0]).toMatchObject({ width: 1, height: 2 });

    // Rotate a ghost item while placing
    const adding = rotateAdding({ ...editor(), adding: { kind: 'bookshelf' } });
    expect(adding.adding).toEqual({ kind: 'bookshelf', facing: 'west' });
    const preview = addPreview('bookshelf', { col: 15, row: 10 }, adding.adding!.facing);
    expect(footprints(preview)[0]).toMatchObject({ width: 1, height: 3 });
  });
});
