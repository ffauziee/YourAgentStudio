import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WebSocket } from 'ws';
import { createStudioServer, type StudioServerInstance } from '../server/index.ts';
import { LayoutStore } from '../server/layoutStore.ts';
import { createDefaultLayout } from '../shared/defaultLayout.ts';
import type { LayoutSnapshot } from '../shared/layoutSchema.ts';
import type { WsMessage } from '../shared/protocol.ts';

let dir: string;
let server: StudioServerInstance | undefined;
let base: string;
const sockets: WebSocket[] = [];

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-layout-test-'));
});

afterEach(async () => {
  vi.restoreAllMocks();
  for (const socket of sockets.splice(0)) socket.terminate();
  await server?.close();
  server = undefined;
  fs.rmSync(dir, { recursive: true, force: true });
});

function draft(revision = 0): LayoutSnapshot {
  const layout = createDefaultLayout();
  layout.furniture.find(item => item.id === 'desk-0')!.col = 14;
  return { revision, layout };
}

async function start() {
  server = createStudioServer({ layoutDir: dir, port: 0 });
  const { port } = await server.start();
  base = 'http://127.0.0.1:' + port;
}

function submit(input: unknown) {
  return fetch(base + '/api/layout', {
    method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input),
  });
}

function subscribe() {
  const socket = new WebSocket(base.replace('http:', 'ws:') + '/ws');
  sockets.push(socket);
  const messages: WsMessage[] = [];
  socket.on('message', data => messages.push(JSON.parse(data.toString())));
  return { socket, messages };
}

describe('shared layout persistence', () => {
  it('writes only placement data, keeps the previous good revision and restores it after corruption', () => {
    const store = new LayoutStore(dir);
    expect(store.getSnapshot()).toEqual({ revision: 0, layout: createDefaultLayout() });
    const first = draft();
    Object.assign(first.layout.furniture[2], { width: 77, height: 33 });
    Object.assign(first.layout, { walkable: [], petSpots: [] });
    expect(store.save(first).ok).toBe(true);
    expect(new LayoutStore(dir).getSnapshot()).toEqual(draft(1));
    expect(store.save({ revision: 1, layout: createDefaultLayout() }).ok).toBe(true);
    expect(new LayoutStore(dir).getSnapshot().revision).toBe(2);
    const primary = path.join(dir, 'layout.json');
    fs.writeFileSync(primary, '{bad');
    const recovered = new LayoutStore(dir);
    const snapshot = recovered.getSnapshot();
    expect(snapshot.layout).toEqual(draft().layout);
    expect(snapshot.warning).toContain('backup');
    expect(snapshot.revision).toBeGreaterThan(2);
    expect(recovered.save(draft(2))).toMatchObject({ ok: false, current: snapshot });
    expect(recovered.save(snapshot).ok).toBe(true);
    expect(new LayoutStore(dir).getSnapshot().warning).toBeUndefined();
    expect(fs.readdirSync(dir).sort()).toEqual(['layout.backup.json', 'layout.json']);
  });

  it('rejects malformed or inaccessible layouts and falls back without rewriting corrupt files', () => {
    const invalid = draft();
    invalid.layout.furniture.push({ kind: 'plant', id: 'obstacle', col: 4, row: 18 });
    fs.writeFileSync(path.join(dir, 'layout.json'), JSON.stringify(invalid));
    fs.writeFileSync(path.join(dir, 'layout.backup.json'), 'null');
    const store = new LayoutStore(dir);
    expect(store.getSnapshot()).toMatchObject({ layout: createDefaultLayout(), warning: expect.stringContaining('default') });
    expect(store.save(null).ok).toBe(false);
    expect(store.save({ revision: 0, layout: { version: 1 } }).ok).toBe(false);
    expect(store.save(invalid)).toMatchObject({ ok: false, issues: [{ code: 'activity_access' }] });
    expect(fs.readFileSync(path.join(dir, 'layout.json'), 'utf8')).toBe(JSON.stringify(invalid));
  });

  it('preserves the primary and in-memory snapshot when the final rename fails', () => {
    const store = new LayoutStore(dir);
    expect(store.save(draft()).ok).toBe(true);
    const rename = fs.renameSync;
    vi.spyOn(fs, 'renameSync').mockImplementation((from, to) => {
      if (to === path.join(dir, 'layout.json')) throw new Error('Disk full');
      rename(from, to);
    });
    expect(() => store.save({ revision: 1, layout: createDefaultLayout() })).toThrow('Disk full');
    expect(store.getSnapshot()).toEqual(draft(1));
    expect(new LayoutStore(dir).getSnapshot()).toEqual(draft(1));
    expect(fs.readdirSync(dir).some(file => file.endsWith('.tmp'))).toBe(false);
  });

  it('allows one writer, updates both browsers and resyncs after a disconnect and restart', async () => {
    await start();
    const a = subscribe();
    const b = subscribe();
    await vi.waitFor(() => expect([a.messages.length, b.messages.length]).toEqual([1, 1]));
    const [first, second] = await Promise.all([submit(draft()), submit({ revision: 0, layout: createDefaultLayout() })]);
    expect([first.status, second.status].sort()).toEqual([200, 409]);
    const saved = await (first.ok ? first : second).json();
    expect(saved.revision).toBe(1);
    expect((await (first.ok ? second : first).json()).current).toEqual(saved);
    await vi.waitFor(() => {
      for (const client of [a, b]) {
        expect(client.messages).toMatchObject([
          { type: 'snapshot', layout: { revision: 0 } }, { type: 'layout', layout: saved },
        ]);
      }
    });
    b.socket.close();
    expect((await submit(draft(1))).status).toBe(200);
    const reconnected = subscribe();
    await vi.waitFor(() => expect(reconnected.messages[0]).toMatchObject({ type: 'snapshot', layout: draft(2) }));
    await server!.close();
    await start();
    expect(await (await fetch(base + '/api/layout')).json()).toEqual(draft(2));
  });

  it('returns errors without a broadcast or a changed revision, then accepts a retry', async () => {
    await start();
    const client = subscribe();
    await vi.waitFor(() => expect(client.messages).toHaveLength(1));
    const invalid = draft();
    invalid.layout.furniture[2].col = -1;
    expect((await submit(invalid)).status).toBe(400);
    const fail = vi.spyOn(fs, 'renameSync').mockImplementationOnce(() => { throw new Error('No space'); });
    expect((await submit(draft())).status).toBe(500);
    fail.mockRestore();
    expect(await (await fetch(base + '/api/layout')).json()).toEqual({ revision: 0, layout: createDefaultLayout() });
    expect((await submit(draft())).status).toBe(200);
    await vi.waitFor(() => expect(client.messages).toHaveLength(2));
    expect(client.messages[1]).toMatchObject({ type: 'layout', layout: draft(1) });
  });

  it('persists rotated desks and non-fixed furniture while rejecting fixed or unknown facings', () => {
    const store = new LayoutStore(dir);
    const rotated = { revision: 0, layout: createDefaultLayout() };
    const desk = rotated.layout.furniture.find(item => item.id === 'desk-4')!;
    desk.facing = 'north';
    const plant = rotated.layout.furniture.find(item => item.id === 'plan-plant')!;
    plant.facing = 'west';
    const sofa = rotated.layout.furniture.find(item => item.id === 'guest-sofa')!;
    sofa.facing = 'north';
    expect(store.save(rotated)).toMatchObject({ ok: true });
    const reloaded = new LayoutStore(dir).getSnapshot();
    expect(reloaded.layout.furniture.find(item => item.id === 'desk-4')?.facing).toBe('north');
    expect(reloaded.layout.furniture.find(item => item.id === 'plan-plant')?.facing).toBe('west');
    expect(reloaded.layout.furniture.find(item => item.id === 'guest-sofa')?.facing).toBe('north');

    const badBoard = { revision: 1, layout: structuredClone(reloaded.layout) };
    badBoard.layout.furniture.find(item => item.kind === 'whiteboard')!.facing = 'east';
    expect(store.save(badBoard)).toMatchObject({ ok: false, error: 'Invalid workstation, orientation or partition.' });

    const badFacing = { revision: 1, layout: structuredClone(reloaded.layout) };
    Object.assign(badFacing.layout.furniture.find(item => item.id === 'plan-plant')!, { facing: 'diagonal' });
    expect(store.save(badFacing)).toMatchObject({ ok: false, error: 'Invalid workstation, orientation or partition.' });
  });
});
