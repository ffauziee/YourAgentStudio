import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { FURNITURE_CATALOG, furnitureDimensions } from '../../shared/furnitureCatalog.ts';
import type { Floorplan, FurnitureKind, LayoutSnapshot, LayoutState } from '../../shared/layoutSchema.ts';
import { validateLayout, type LayoutIssue } from '../../shared/layoutValidator.ts';
import { screenToTile, simTileToLocal, type Camera, type IsoPoint } from '../renderer/isometric.ts';
import { DIORAMA_CANVAS_H as H, DIORAMA_CANVAS_W as W, RENDER_SCALE } from '../renderer/roomLayout.ts';
import { generateProjectTheme, type ProjectTheme } from '../simulation/seed.ts';
import {
  addPreview, canAdd, canDuplicate, canRemove, canRotate, createEditor, drop, duplicateSelected,
  footprints, isDirty, movePreview, nameOf, placementError, removeSelected, resetDraft,
  rotateAdding, rotateSelected, type EditorState, type Gesture, type Placement,
} from './layoutEditor.ts';
import { redo, undo } from './editorHistory.ts';
import { createPreview, iso } from './preview.ts';
import './editor.css';

interface EditorProps {
  plan: Floorplan;
  layout: LayoutState | null;
  onSave: (snapshot: LayoutSnapshot) => Promise<void>;
  theme?: ProjectTheme;
  carpets: boolean;
  agents: number;
  waiting: number;
  connection: 'connecting' | 'connected' | 'offline';
  onClose: () => void;
}

const catalog = (Object.keys(FURNITURE_CATALOG) as FurnitureKind[]).filter(canAdd);
const categories = [...new Set(catalog.map(kind => FURNITURE_CATALOG[kind].category))];

function fit(stage: HTMLElement) {
  const { clientWidth: w, clientHeight: h } = stage;
  const zoom = Math.max(0.2 / RENDER_SCALE, Math.min(w / W, h / H) * 0.96);
  return { x: (w - W * zoom) / 2, y: (h - H * zoom) / 2, zoom };
}

function zoomAt(camera: Camera, point: IsoPoint, factor: number) {
  const zoom = Math.min(6 / RENDER_SCALE, Math.max(0.2 / RENDER_SCALE, camera.zoom * factor));
  return {
    zoom,
    x: point.x - (point.x - camera.x) * zoom / camera.zoom,
    y: point.y - (point.y - camera.y) * zoom / camera.zoom,
  };
}

export function LayoutEditor({ plan, layout, onSave, theme, carpets, agents, waiting, connection, onClose }: EditorProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const discard = useRef<HTMLDialogElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const [state, setState] = useState(() => createEditor(plan));
  const [revision, setRevision] = useState(layout?.revision ?? 0);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [reload, setReload] = useState(false);
  // Freeze the preview theme and layout at entry, even if the first project changes.
  const [preview] = useState(() => createPreview(plan, theme ?? generateProjectTheme('studio'), carpets));
  const [camera, setCamera] = useState<Camera>({ x: 0, y: 0, zoom: 1 });
  const [grid, setGrid] = useState(true);
  const [walkable, setWalkable] = useState(false);
  const [problems, setProblems] = useState(false);
  const [focusedIssue, setFocusedIssue] = useState<LayoutIssue>();
  const [ghost, setGhost] = useState<Placement | null>(null);
  const [rejection, setRejection] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const { draft, adding, selectedId } = state;
  const validation = useMemo(() => validateLayout(draft), [draft]);
  const { issues, valid } = validation;
  const focus = focusedIssue && issues.includes(focusedIssue) ? focusedIssue : undefined;
  const dirty = isDirty(state);
  const stale = layout && layout.revision !== revision;
  const offline = connection !== 'connected';
  const canSave = layout && !offline && !saving && !stale && valid && (dirty || layout.warning);
  const notice = saving ? '' : offline ? 'Disconnected. Your draft is still here. Save after reconnecting.'
    : !layout ? 'Layout unavailable. Check the server connection or restart the server.'
    : stale ? 'The shared layout changed. Your draft is intact. Load the latest version to edit it.'
    : saveError || layout.warning;
  const selected = [...draft.furniture, ...draft.partitions].find(item => item.id === selectedId);
  const error = ghost ? placementError(draft, ghost) : rejection;
  const inspected = ghost ?? selected;
  const size = inspected && footprints(inspected)[0];
  const filtered = catalog.filter(kind => {
    const entry = FURNITURE_CATALOG[kind];
    return (!category || category === entry.category) &&
      entry.name.toLowerCase().includes(query.trim().toLowerCase());
  });

  useLayoutEffect(() => {
    const modal = dialog.current!;
    const viewport = stage.current!;
    modal.showModal();
    const resize = new ResizeObserver(() => setCamera(fit(viewport)));
    // Inspector text can wrap during a drag. Fit only on window changes so
    // the tile under the pointer and a focused problem stay in view.
    resize.observe(modal);
    return () => {
      resize.disconnect();
      modal.close();
    };
  }, []);

  useLayoutEffect(() => {
    preview.render(canvas.current!.getContext('2d')!, draft, grid, selected, ghost, Boolean(error),
      { validation, walkable, focus });
  }, [preview, draft, grid, selected, ghost, error, validation, walkable, focus]);

  function point(event: { clientX: number; clientY: number }) {
    const rect = stage.current!.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  function candidate(p: IsoPoint, view = camera) {
    const tile = screenToTile(p, view, iso);
    if (adding) return addPreview(adding.kind, tile, adding.facing);
    const drag = gesture.current;
    return drag?.type === 'move' ? movePreview(drag, tile) : null;
  }

  function start(event: PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary || event.button !== 0) return;
    event.currentTarget.focus({ preventScroll: true });
    setRejection(null);
    setFocusedIssue(undefined);
    setProblems(false);
    event.currentTarget.setPointerCapture(event.pointerId);
    const p = point(event);
    if (adding) {
      setGhost(candidate(p));
      return;
    }
    const item = preview.pick({ x: (p.x - camera.x) / camera.zoom, y: (p.y - camera.y) / camera.zoom });
    setState({ ...state, selectedId: item?.id ?? null });
    gesture.current = item
      ? { type: 'move', start: screenToTile(p, camera, iso), item }
      : { type: 'pan', start: p, camera };
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary) return;
    const p = point(event);
    const drag = gesture.current;
    if (drag?.type === 'pan') {
      setCamera({ ...drag.camera, x: drag.camera.x + p.x - drag.start.x, y: drag.camera.y + p.y - drag.start.y });
    } else if (drag || adding) {
      setGhost(candidate(p));
    } else {
      const hit = preview.pick({ x: (p.x - camera.x) / camera.zoom, y: (p.y - camera.y) / camera.zoom });
      event.currentTarget.style.cursor = hit ? 'move' : 'grab';
    }
  }

  function stop() {
    gesture.current = null;
    setGhost(null);
  }

  function place(item: Placement) {
    const next = drop(state, item);
    setRejection(next === state ? placementError(draft, item) : null);
    setState(next);
  }

  function finish(event: PointerEvent<HTMLDivElement>) {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const p = point(event);
    const item = candidate(p);
    if (item && p.x >= 0 && p.y >= 0 && p.x < event.currentTarget.clientWidth && p.y < event.currentTarget.clientHeight) {
      place(item);
    }
    stop();
  }

  function applyEdit(next: EditorState) {
    stop();
    setRejection(null);
    setFocusedIssue(undefined);
    setProblems(false);
    setState(next);
  }

  function choose(kind: FurnitureKind | null) {
    applyEdit({ ...state, selectedId: null, adding: kind ? { kind } : null });
  }

  function duplicate() {
    if (!selected || !canDuplicate(selected)) return;
    applyEdit(duplicateSelected(state));
    const { width, height } = furnitureDimensions(selected.kind, selected.facing);
    const nearby = [[width, 0], [0, height], [-width, 0], [0, -height]]
      .map(([dc, dr]) => ({ ...selected, id: '', col: selected.col + dc, row: selected.row + dr }));
    setGhost(nearby.find(item => !placementError(draft, item)) ?? nearby[0]);
  }

  function escape() {
    if (gesture.current) {
      if (gesture.current.type === 'pan') setCamera(gesture.current.camera);
      stop();
    } else if (adding) applyEdit({ ...state, adding: null });
    else if (problems) setProblems(false);
    else cancel();
  }

  function locate(issue: LayoutIssue) {
    stop();
    setProblems(false);
    setRejection(null);
    setFocusedIssue(issue);
    const cause = [...draft.furniture, ...draft.partitions].find(i => i.id === issue.objectIds[0]);
    setState({ ...state, adding: null, selectedId: cause?.id ?? null });
    const tile = issue.tiles[0] ?? cause;
    if (!tile) return;
    const { dc, dr } = simTileToLocal(tile.col, tile.row);
    const center = iso.pt(dc + 0.5, dr + 0.5);
    const el = stage.current!;
    const scale = Math.max(camera.zoom, Math.min(2.5 / RENDER_SCALE, fit(el).zoom * 1.65));
    setCamera({ x: el.clientWidth / 2 - center.x * scale, y: el.clientHeight / 2 - center.y * scale, zoom: scale });
  }

  function cancel() {
    stop();
    setReload(false);
    if (dirty) discard.current!.showModal();
    else onClose();
  }

  function loadLatest() {
    if (!layout) return;
    stop();
    discard.current!.close();
    setState(createEditor(plan));
    setRevision(layout.revision);
    setSaveError('');
    setRejection(null);
    setProblems(false);
    setReload(false);
  }

  async function save() {
    if (!canSave || gesture.current || discard.current?.open) return;
    choose(null);
    setSaving(true);
    setSaveError('');
    try {
      await onSave({ revision, layout: draft });
      onClose();
    } catch (err) {
      setSaving(false);
      setSaveError(err instanceof Error && err.name === 'Error'
        ? err.message : 'Save could not be confirmed. Your draft is intact. Check the connection and retry.');
    }
  }

  function zoom(factor: number) {
    const el = stage.current!;
    setCamera(zoomAt(camera, { x: el.clientWidth / 2, y: el.clientHeight / 2 }, factor));
  }

  // A toolbar button can lose focus when it becomes disabled after a command.
  // Listen for the lifetime of this modal, including when focus falls back to body.
  const shortcut = useEffectEvent((event: KeyboardEvent) => {
    if (event.defaultPrevented || event.isComposing || event.altKey || discard.current?.open) return;
    if (event.target instanceof HTMLElement &&
      (event.target.isContentEditable || event.target.matches('input, textarea, select'))) return;
    const key = event.key.toLowerCase();
    const modifier = event.ctrlKey || event.metaKey;
    if (modifier ? !['z', 'y', 'd', 's'].includes(key) : !['r', 'delete', 'escape'].includes(key)) return;
    if (event.shiftKey && !(modifier && key === 'z')) return;
    event.preventDefault();
    if (saving || event.repeat) return;
    if (key === 'escape') return escape();
    if (gesture.current) return;
    if (key === 's') return void save();
    if (key === 'z' && !event.shiftKey) return applyEdit(undo(state));
    if (key === 'y' || key === 'z') return applyEdit(redo(state));
    if (adding) {
      if (key === 'r') {
        const next = rotateAdding(state);
        setState(next);
        if (ghost && canRotate(ghost) && next.adding) {
          setGhost({ ...ghost, facing: next.adding.facing });
        }
      }
      return;
    }
    if (!selected) return;
    if (key === 'd') duplicate();
    if (key === 'r') applyEdit(rotateSelected(state));
    if (key === 'delete') applyEdit(removeSelected(state));
  });

  useEffect(() => {
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, []);

  return (
    <dialog ref={dialog} className="layout-editor" aria-label="Layout editor" aria-busy={saving}
      onCancel={event => {
        event.preventDefault();
        if (!saving && !document.activeElement?.matches('input, textarea, select')) escape();
      }}>
      <header className="edit-header">
        <h1><span aria-hidden="true">▦</span> LAYOUT EDITOR</h1>
        <span className="edit-draft">{dirty ? '● MODIFIED' : 'SHARED'} · R{revision}</span>
        <button className="game-btn" disabled={saving || !state.past.length}
          title="Undo (Ctrl+Z)" onClick={() => applyEdit(undo(state))}>UNDO</button>
        <button className="game-btn" disabled={saving || !state.future.length}
          title="Redo (Ctrl+Y)" onClick={() => applyEdit(redo(state))}>REDO</button>
        <div className="edit-live">
          <span className={'ws-gem ws-gem-' + connection} />
          {connection === 'connected' ? 'LIVE' : connection.toUpperCase()} · {agents} AGENTS
          {waiting > 0 && <strong> {waiting} WAITING!</strong>}
        </div>
        <button className="game-btn" disabled={saving} title="Restore the default layout in this draft"
          onClick={() => applyEdit(resetDraft(state))}>RESET</button>
        <button className="game-btn edit-save" disabled={!canSave} onClick={() => void save()}
          title={valid ? 'Save for all projects (Ctrl+S)' : 'Resolve all layout problems before saving.'}>
          {saving ? 'SAVING…' : 'SAVE'}
        </button>
        <button className="game-btn" disabled={saving} onClick={cancel}>CANCEL</button>
        {notice && <div className="edit-notice" role="alert">
          {notice}
          {stale && !offline && <button className="game-btn" onClick={() => {
            if (!dirty) loadLatest();
            else {
              setReload(true);
              discard.current!.showModal();
            }
          }}>LOAD LATEST</button>}
        </div>}
      </header>

      <aside className="edit-catalog" inert={saving}>
        <h2>FURNITURE <span>{filtered.length}</span></h2>
        <input type="search" aria-label="Search furniture" placeholder="Search furniture…"
          value={query} onChange={event => setQuery(event.target.value)} />
        <select aria-label="Category" value={category} onChange={event => setCategory(event.target.value)}>
          <option value="">All categories</option>
          {categories.map(cat => <option key={cat} value={cat}>{cat[0].toUpperCase() + cat.slice(1)}</option>)}
        </select>
        <div className="edit-items">
          {filtered.map(kind => (
            <button key={kind} className="edit-card" aria-pressed={adding?.kind === kind}
              title={'Add ' + FURNITURE_CATALOG[kind].name}
              onClick={() => choose(adding?.kind === kind ? null : kind)}
              draggable onDragStart={event => {
                event.dataTransfer.setData('text/plain', kind);
                event.dataTransfer.effectAllowed = 'copy';
                choose(kind);
              }}
              onDragEnd={stop}>
              <img src={preview.thumbnail(kind)} draggable={false} alt="" />
              <span>{FURNITURE_CATALOG[kind].name}</span>
            </button>
          ))}
          {!filtered.length && <p>No matching furniture</p>}
        </div>
      </aside>

      <section className="edit-workspace" inert={saving}>
        <div className="edit-tools">
          <strong>SHARED STUDIO</strong>
          <span>All projects</span>
          <button className={'game-btn' + (walkable ? ' game-btn-active' : '')}
            aria-pressed={walkable} aria-label="Show Walkable Area" title="Show Walkable Area"
            onClick={() => setWalkable(!walkable)}>WALKABLE</button>
          <button className={'game-btn edit-status ' + (valid ? 'valid' : 'warning')}
            aria-expanded={problems} aria-label="Show Problems" title="Show Problems"
            onClick={() => setProblems(!problems)}>
            {valid ? '✓ VALID' : '⚠ ' + issues.length + (issues.length === 1 ? ' PROBLEM' : ' PROBLEMS')} ▾
          </button>
          <button className={'game-btn' + (grid ? ' game-btn-active' : '')}
            aria-pressed={grid} onClick={() => setGrid(!grid)}>GRID</button>
          <button className="game-btn" aria-label="Zoom out" onClick={() => zoom(0.8)}>−</button>
          <output>{Math.round(camera.zoom * 100)}%</output>
          <button className="game-btn" aria-label="Zoom in" onClick={() => zoom(1.25)}>+</button>
          <button className="game-btn" onClick={() => setCamera(fit(stage.current!))}>FIT</button>
        </div>
        {problems && (
          <aside className="edit-problems game-panel" aria-label="Layout problems">
            <h2>LAYOUT CHECK</h2>
            {valid ? <p className="valid">✓ All paths and activity points are accessible.</p> :
              issues.map((issue, index) => (
                <button key={index} onClick={() => locate(issue)}
                  className={issue.severity === 'error' ? 'edit-error' : 'warning'}>
                  ⚠ {issue.message}
                  {issue.tiles[0] && <small>COL {issue.tiles[0].col} · ROW {issue.tiles[0].row} ↗</small>}
                </button>
              ))}
            <p>Blue dashes mark the doorway and main aisle. Keep both clear.</p>
          </aside>
        )}
        <div className={'edit-stage' + (adding ? ' placing' : '')} ref={stage} tabIndex={-1}
          onPointerDown={start} onPointerMove={move} onPointerUp={finish}
          onPointerCancel={stop} onLostPointerCapture={stop}
          onPointerLeave={() => { if (!gesture.current) setGhost(null); }}
          onWheel={event => {
            if (gesture.current) return;
            const p = point(event);
            const view = zoomAt(camera, p, event.deltaY < 0 ? 1.12 : 1 / 1.12);
            setCamera(view);
            setGhost(candidate(p, view));
          }}
          onDragOver={event => {
            if (!adding) return;
            event.preventDefault();
            event.dataTransfer.dropEffect = 'copy';
            setGhost(candidate(point(event)));
          }}
          onDragLeave={stop}
          onDrop={event => {
            event.preventDefault();
            const item = adding && candidate(point(event));
            if (item) place(item);
            stop();
          }}>
          <canvas ref={canvas} width={W} height={H} aria-label="Shared studio preview"
            style={{ transform: 'translate(' + camera.x + 'px,' + camera.y + 'px) scale(' + camera.zoom + ')' }} />
        </div>
        <div className="edit-inspector">
          <div>
            <strong>{adding && selected && 'Copy · '}
              {inspected ? nameOf(inspected) : adding ? FURNITURE_CATALOG[adding.kind].name : 'Select furniture'}
            </strong>
            <div role="status" className={error ? 'edit-error' : ghost ? 'valid' : !valid ? 'warning' : ''}>
              {error ? '✕ ' + error : ghost ? '✓ Free tile · Release or click to place'
                : adding ? 'Click a free tile to place'
                : !valid ? '⚠ ' + (focus ?? issues[0]).message
                : selected ? 'Drag to move' : 'Drag furniture to move · Drag floor to pan · Scroll to zoom'}
            </div>
          </div>
          {walkable && <span className="valid">✓ {validation.reachable.length} reachable tiles</span>}
          {inspected && size && <div className="edit-coords">
            <span>COL <b>{inspected.col}</b></span><span>ROW <b>{inspected.row}</b></span>
            <span>SIZE <b>{size.width} × {size.height}</b></span>
            {canRotate(inspected) && <span>FACING <b>{(inspected.facing ?? 'south').toUpperCase()}</b></span>}
          </div>}
          {adding ? <div className="edit-actions">
            {FURNITURE_CATALOG[adding.kind].rotatable && <button className="game-btn" title="Rotate clockwise (R)"
              onClick={() => {
                const next = rotateAdding(state);
                setState(next);
                if (ghost && canRotate(ghost) && next.adding) {
                  setGhost({ ...ghost, facing: next.adding.facing });
                }
              }}>ROTATE</button>}
            <button className="game-btn" title="Stop placing (Esc)" onClick={escape}>STOP PLACING</button>
          </div>
            : selected && <div className="edit-actions">
              {canDuplicate(selected) && <button className="game-btn" title="Duplicate (Ctrl+D)"
                onClick={duplicate}>DUPLICATE</button>}
              {canRotate(selected) && <button className="game-btn" title="Rotate clockwise (R)"
                onClick={() => applyEdit(rotateSelected(state))}>ROTATE</button>}
              {canRemove(draft, selected)
                ? <button className="game-btn game-btn-danger" title="Remove (Delete)"
                    onClick={() => applyEdit(removeSelected(state))}>REMOVE</button>
                : <span>Required</span>}
            </div>}
        </div>
      </section>

      <dialog className="edit-discard game-panel" ref={discard} aria-labelledby="discard-title"
        onCancel={event => event.stopPropagation()}>
        <h2 id="discard-title">{reload ? 'Replace your draft?' : 'Discard layout changes?'}</h2>
        <p>{reload ? 'Loading the shared layout will discard your unsaved changes.'
          : 'This draft will be lost. Your live studio will stay unchanged.'}</p>
        <button className="game-btn" onClick={() => discard.current!.close()}>KEEP EDITING</button>
        <button className="game-btn game-btn-danger" onClick={reload ? loadLatest : onClose}>
          {reload ? 'REPLACE DRAFT' : 'DISCARD'}
        </button>
      </dialog>
    </dialog>
  );
}
