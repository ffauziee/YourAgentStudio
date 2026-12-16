import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { WebSocket } from 'ws';
import { createStudioServer, type StudioServerInstance } from '../server/index.ts';

function connectWs(port: number): Promise<WebSocket> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
    ws.once('open', () => resolve(ws));
    ws.once('error', reject);
  });
}

function closeWs(ws: WebSocket): Promise<void> {
  return new Promise((resolve) => {
    if (ws.readyState === WebSocket.CLOSED) {
      resolve();
      return;
    }
    ws.once('close', () => resolve());
    ws.close();
  });
}

describe('Studio server idle auto-shutdown', () => {
  const servers: StudioServerInstance[] = [];
  const tempDirs: string[] = [];

  afterEach(async () => {
    while (servers.length > 0) {
      await servers.pop()!.close();
    }
    while (tempDirs.length > 0) {
      fs.rmSync(tempDirs.pop()!, { recursive: true, force: true });
    }
  });

  it('cancels shutdown on quick reconnect (page refresh) and shuts down once all tabs stay closed', async () => {
    const onIdleShutdown = vi.fn();
    const studio = createStudioServer({
      port: 0,
      idleShutdownMs: 180,
      onIdleShutdown,
    });
    servers.push(studio);
    const { port } = await studio.start();

    // First tab opens and closes (like hitting F5)
    const tab1 = await connectWs(port);
    await closeWs(tab1);

    // Quick reconnect within grace window must cancel idle shutdown
    await new Promise((r) => setTimeout(r, 60));
    const tab2 = await connectWs(port);
    await new Promise((r) => setTimeout(r, 220));
    expect(onIdleShutdown).not.toHaveBeenCalled();

    // Now close the last tab and stay closed -> server should auto-shutdown
    await closeWs(tab2);
    await new Promise((r) => setTimeout(r, 260));
    expect(onIdleShutdown).toHaveBeenCalledTimes(1);
  });

  it('suspends hooks on idle shutdown and restores them on the next server start', async () => {
    const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-studio-lifecycle-'));
    tempDirs.push(tempRoot);
    const homeDir = path.join(tempRoot, 'home');
    const localAppDataDir = path.join(tempRoot, 'localappdata');
    fs.mkdirSync(homeDir, { recursive: true });
    fs.mkdirSync(localAppDataDir, { recursive: true });

    const onIdleShutdown = vi.fn();
    const first = createStudioServer({
      port: 0,
      idleShutdownMs: 120,
      autoManageHooks: true,
      hookManagerOptions: { homeDir, localAppDataDir },
      onIdleShutdown,
    });
    servers.push(first);
    const { port } = await first.start();

    // Install both hooks while the server is running
    expect(first.hookManager.install(['codex', 'antigravity']).ok).toBe(true);
    expect(first.hookManager.getStatus().every((s) => s.installed)).toBe(true);

    // Connect and close browser tab -> idle shutdown should suspend hooks
    const tab = await connectWs(port);
    await closeWs(tab);
    await new Promise((r) => setTimeout(r, 220));

    expect(onIdleShutdown).toHaveBeenCalledTimes(1);
    expect(first.hookManager.getStatus().every((s) => !s.installed)).toBe(true);

    // Starting a new server instance restores suspended hooks automatically
    const second = createStudioServer({
      port: 0,
      autoManageHooks: true,
      hookManagerOptions: { homeDir, localAppDataDir },
    });
    servers.push(second);
    await second.start();
    expect(second.hookManager.getStatus().every((s) => s.installed)).toBe(true);

    // Closing a second server that never bound a port must not suspend active hooks
    const conflict = createStudioServer({
      port: (second.server.address() as { port: number }).port,
      autoManageHooks: true,
      hookManagerOptions: { homeDir, localAppDataDir },
    });
    await expect(conflict.start()).rejects.toThrow();
    await conflict.close();
    expect(second.hookManager.getStatus().every((s) => s.installed)).toBe(true);
  });
});
