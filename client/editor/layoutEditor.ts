import { createDefaultLayout } from '../../shared/defaultLayout.ts';
import { FURNITURE_CATALOG, furnitureDimensions } from '../../shared/furnitureCatalog.ts';
import { isPartition, type Placement } from '../../shared/layoutGeometry.ts';
import { validatePlacement } from '../../shared/layoutValidator.ts';
import {
  LAYOUT_VERSION, type Floorplan, type FurnitureKind, type FurniturePlacement,
  type StudioLayout, type TileCoord,
} from '../../shared/layoutSchema.ts';
import type { Camera, IsoPoint } from '../renderer/isometric.ts';
import { commitDraft, type EditorState } from './editorHistory.ts';

export { isDirty, type EditorState } from './editorHistory.ts';
export { footprints, isPartition, nameOf, type Placement } from '../../shared/layoutGeometry.ts';
export type Gesture =
  | { type: 'pan'; start: IsoPoint; camera: Camera }
  | { type: 'move'; start: TileCoord; item: Placement };

export function createEditor(plan: Floorplan): EditorState {
  const initial: StudioLayout = {
    version: LAYOUT_VERSION,
    furniture: plan.furniture.map(({ width, height, ...item }) => item),
    partitions: plan.partitions.map(({ id, kind, col, row }) => ({ id, kind, col, row })),
  };
  return { initial, draft: initial, selectedId: null, adding: null, past: [], future: [] };
}

export function resetDraft(state: EditorState): EditorState {
  return commitDraft(state, createDefaultLayout(), null);
}

export function movePreview(drag: Extract<Gesture, { type: 'move' }>, tile: TileCoord): Placement {
  return {
    ...drag.item,
    col: drag.item.col + Math.round(tile.col - drag.start.col),
    row: drag.item.row + Math.round(tile.row - drag.start.row),
  };
}

export function addPreview(kind: FurnitureKind, tile: TileCoord, facing?: FurniturePlacement['facing']): FurniturePlacement {
  const { width, height } = furnitureDimensions(kind, facing);
  return { id: '', kind, col: Math.round(tile.col - width / 2), row: Math.round(tile.row - height / 2),
    ...(facing && { facing }) };
}

export function placementError(draft: StudioLayout, item: Placement) {
  return validatePlacement(draft, item)?.message ?? null;
}

export function canAdd(kind: FurnitureKind) {
  const rule = FURNITURE_CATALOG[kind].rule;
  return rule !== 'required' && rule !== 'fixed';
}

export function canDuplicate(item: Placement): item is FurniturePlacement {
  return !isPartition(item) && canAdd(item.kind);
}

export function duplicateSelected(state: EditorState): EditorState {
  const item = state.draft.furniture.find(entry => entry.id === state.selectedId);
  if (!item || !canDuplicate(item)) return state;
  return { ...state, adding: { kind: item.kind, facing: item.facing } };
}

export function canRotate(item: Placement): item is FurniturePlacement {
  return !isPartition(item) && !!FURNITURE_CATALOG[item.kind].rotatable;
}

const clockwise = { north: 'east', east: 'south', south: 'west', west: 'north' } as const;

export function rotateAdding(state: EditorState): EditorState {
  if (!state.adding || !FURNITURE_CATALOG[state.adding.kind].rotatable) return state;
  return {
    ...state,
    adding: { ...state.adding, facing: clockwise[state.adding.facing ?? 'south'] },
  };
}

export function rotateSelected(state: EditorState): EditorState {
  const { draft, selectedId } = state;
  const item = draft.furniture.find(entry => entry.id === selectedId);
  if (!item || !canRotate(item)) return state;
  const nextFacing = clockwise[item.facing ?? 'south'];
  const oldSize = furnitureDimensions(item.kind, item.facing);
  const nextSize = furnitureDimensions(item.kind, nextFacing);
  const centerDc = Math.round((oldSize.width - nextSize.width) / 2);
  const centerDr = Math.round((oldSize.height - nextSize.height) / 2);

  // Try exact anchor first (preserves 1x1 & identical footprint positions), then center-preserving
  // and small nearby nudges so rotating rectangular furniture near walls works smoothly.
  const candidates: Array<[number, number]> = [
    [0, 0],
    [centerDc, centerDr],
    [centerDc - 1, centerDr],
    [centerDc + 1, centerDr],
    [centerDc, centerDr - 1],
    [centerDc, centerDr + 1],
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ];

  let rotated: FurniturePlacement | null = null;
  for (const [dc, dr] of candidates) {
    const attempt: FurniturePlacement = {
      ...item,
      col: item.col + dc,
      row: item.row + dr,
      facing: nextFacing,
    };
    if (!placementError(draft, attempt)) {
      rotated = attempt;
      break;
    }
  }
  if (!rotated) return state;
  const furniture = draft.furniture.map(entry => entry === item ? rotated : entry);
  return commitDraft(state, { ...draft, furniture }, selectedId);
}

export function drop(state: EditorState, item: Placement): EditorState {
  const draft = state.draft;
  if (placementError(draft, item)) return state;
  if (!item.id) {
    if (!canDuplicate(item)) return state;
    const created = { ...item, id: crypto.randomUUID() };
    return commitDraft(state, { ...draft, furniture: [...draft.furniture, created] }, created.id);
  }
  const move = <T extends Placement>(current: T) => current.id === item.id
    ? { ...current, col: item.col, row: item.row } : current;
  if (!isPartition(item) && FURNITURE_CATALOG[item.kind].rule === 'fixed') return state;
  return commitDraft(state, {
    ...draft, furniture: draft.furniture.map(move), partitions: draft.partitions.map(move),
  }, item.id);
}

export function canRemove(draft: StudioLayout, item: Placement) {
  if (isPartition(item) || !canAdd(item.kind)) return false;
  const rule = FURNITURE_CATALOG[item.kind].rule;
  return rule === 'optional' || draft.furniture.some(other =>
    other.id !== item.id && FURNITURE_CATALOG[other.kind].rule === rule);
}

export function removeSelected(state: EditorState): EditorState {
  const { draft, selectedId } = state;
  const item = draft.furniture.find(entry => entry.id === selectedId);
  if (!item || !canRemove(draft, item)) return state;
  return commitDraft(state, {
    ...draft, furniture: draft.furniture.filter(entry => entry !== item),
  }, null);
}
