import type { Placement } from '../../shared/layoutGeometry.ts';
import type { FurniturePlacement, StudioLayout } from '../../shared/layoutSchema.ts';

// Drafts are immutable. Keep their references, never the gesture or preview.
interface Snapshot {
  draft: StudioLayout;
  selectedId: string | null;
}

export interface EditorState extends Snapshot {
  initial: StudioLayout;
  adding: Pick<FurniturePlacement, 'kind' | 'facing'> | null;
  past: Snapshot[];
  future: Snapshot[];
}

function snapshot({ draft, selectedId }: EditorState): Snapshot {
  return { draft, selectedId };
}

function samePosition(a: Placement, b: Placement) {
  return a.id === b.id && a.kind === b.kind && a.col === b.col && a.row === b.row;
}

function sameLayout(a: StudioLayout, b: StudioLayout) {
  if (a === b) return true;
  if (a.furniture.length !== b.furniture.length || a.partitions.length !== b.partitions.length) return false;
  return a.partitions.every((item, i) => samePosition(item, b.partitions[i])) &&
    a.furniture.every((item, i) => {
      const other = b.furniture[i];
      // A chair saved before rotation was supported can omit its default direction.
      return item === other || (samePosition(item, other) && item.deskIndex === other.deskIndex &&
        (item.facing ?? 'south') === (other.facing ?? 'south'));
    });
}

export function isDirty({ initial, draft }: EditorState) {
  return !sameLayout(initial, draft);
}

export function commitDraft(state: EditorState, draft: StudioLayout, selectedId: string | null): EditorState {
  if (sameLayout(state.draft, draft)) return { ...state, selectedId, adding: null };
  return { ...state, draft, selectedId, adding: null, past: [...state.past, snapshot(state)], future: [] };
}

export function undo(state: EditorState): EditorState {
  const previous = state.past.at(-1);
  if (!previous) return state;
  return { ...state, ...previous, adding: null, past: state.past.slice(0, -1),
    future: [...state.future, snapshot(state)] };
}

export function redo(state: EditorState): EditorState {
  const next = state.future.at(-1);
  if (!next) return state;
  return { ...state, ...next, adding: null, past: [...state.past, snapshot(state)],
    future: state.future.slice(0, -1) };
}
