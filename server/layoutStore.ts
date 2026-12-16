import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createDefaultLayout } from '../shared/defaultLayout.ts';
import { FURNITURE_CATALOG } from '../shared/furnitureCatalog.ts';
import type { LayoutSnapshot, LayoutState, StudioLayout } from '../shared/layoutSchema.ts';
import { validateLayout, type LayoutIssue } from '../shared/layoutValidator.ts';

type SaveResult =
  | { ok: true; snapshot: LayoutSnapshot }
  | { ok: false; error: string; issues?: LayoutIssue[]; current?: LayoutState };

const defaults = createDefaultLayout();

function decode(input: unknown): SaveResult {
  const { revision, layout } = (input ?? {}) as Partial<LayoutSnapshot>;
  if (typeof revision !== 'number' || !Number.isSafeInteger(revision) || revision < 0 ||
    revision >= Number.MAX_SAFE_INTEGER || !layout) {
    return { ok: false, error: 'Expected a layout and its revision.' };
  }
  const { issues } = validateLayout(layout);
  if (issues.length) return { ok: false, error: issues[0].message, issues };

  // IDs drive effect anchors and seat assignments. A client may move a fixture,
  // but cannot repurpose an existing ID or change a divider's size.
  const byId = new Map([...layout.furniture, ...layout.partitions].map(item => [item.id, item]));
  for (const original of defaults.furniture) {
    const item = byId.get(original.id);
    if ((item && item.kind !== original.kind) || (!item && FURNITURE_CATALOG[original.kind].rule === 'required')) {
      return { ok: false, error: 'Changed catalog identity.' };
    }
  }
  if (layout.partitions.length !== defaults.partitions.length ||
    defaults.partitions.some(p => byId.get(p.id)?.kind !== p.kind) ||
    layout.furniture.some(item => {
      if (item.kind === 'desk' && item.id !== 'desk-' + item.deskIndex) return true;
      if (item.kind !== 'desk' && item.deskIndex !== undefined) return true;
      return item.facing !== undefined &&
        (!FURNITURE_CATALOG[item.kind].rotatable || !['north', 'south', 'east', 'west'].includes(item.facing));
    })) {
    return { ok: false, error: 'Invalid workstation, orientation or partition.' };
  }

  // Never persist client-supplied dimensions, routes, effects or grid data.
  const clean: StudioLayout = {
    version: layout.version,
    furniture: layout.furniture.map(({ id, kind, col, row, deskIndex, facing }) => ({
      id, kind, col, row, ...(deskIndex !== undefined && { deskIndex }), ...(facing && { facing }),
    })),
    partitions: layout.partitions.map(({ id, kind, col, row }) => ({ id, kind, col, row })),
  };
  return { ok: true, snapshot: { revision, layout: clean } };
}

function readSnapshot(file: string): LayoutSnapshot | null {
  try {
    const result = decode(JSON.parse(fs.readFileSync(file, 'utf8')));
    return result.ok ? result.snapshot : null;
  } catch {
    return null;
  }
}

function replaceFile(file: string, snapshot: LayoutSnapshot) {
  const temp = file + '.' + randomUUID() + '.tmp';
  try {
    fs.writeFileSync(temp, JSON.stringify(snapshot), { flag: 'wx', flush: true });
    fs.renameSync(temp, file);
  } catch (error) {
    fs.rmSync(temp, { force: true });
    throw error;
  }
}

export class LayoutStore {
  private readonly primary: string;
  private readonly backup: string;
  private current: LayoutState;

  constructor(private readonly directory = path.join(
    process.env.LOCALAPPDATA ?? path.join(os.homedir(), 'AppData', 'Local'), 'agent-studio',
  )) {
    this.primary = path.join(directory, 'layout.json');
    this.backup = path.join(directory, 'layout.backup.json');
    const saved = readSnapshot(this.primary);
    if (saved) {
      this.current = saved;
    } else if (fs.existsSync(this.primary) || fs.existsSync(this.backup)) {
      const backup = readSnapshot(this.backup);
      // Never reuse the lost revision, even if another editor was left open.
      this.current = {
        revision: Math.max(Date.now(), (backup?.revision ?? 0) + 2),
        layout: backup?.layout ?? createDefaultLayout(),
        warning: backup ? 'Layout unavailable. Using the last valid backup.'
          : 'Layout and backup unavailable. Using the default studio.',
      };
    } else {
      this.current = { revision: 0, layout: createDefaultLayout() };
    }
  }

  getSnapshot(): LayoutState {
    return structuredClone(this.current);
  }

  // The revision check and both small local writes run in one event-loop turn.
  // A second PUT cannot pass the same check before the first commits.
  save(input: unknown): SaveResult {
    const decoded = decode(input);
    if (!decoded.ok) return decoded;
    const { revision, layout } = decoded.snapshot;
    if (revision !== this.current.revision) {
      return { ok: false, error: 'A newer layout is available.', current: this.getSnapshot() };
    }
    const next = { revision: revision + 1, layout };
    fs.mkdirSync(this.directory, { recursive: true });
    replaceFile(this.backup, { revision, layout: this.current.layout });
    replaceFile(this.primary, next);
    this.current = next;
    return { ok: true, snapshot: this.getSnapshot() };
  }
}
