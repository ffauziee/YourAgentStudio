import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  ANTIGRAVITY_FLAT_EVENTS,
  ANTIGRAVITY_MATCHER_EVENTS,
  CODEX_HOOK_EVENTS,
  HookManager,
} from '../server/hookManager.ts';

describe('HookManager', () => {
  let tempRoot: string;
  let homeDir: string;
  let localAppDataDir: string;

  beforeEach(() => {
    tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-studio-hooks-'));
    homeDir = path.join(tempRoot, 'home');
    localAppDataDir = path.join(tempRoot, 'localappdata');
    fs.mkdirSync(homeDir, { recursive: true });
    fs.mkdirSync(localAppDataDir, { recursive: true });
  });

  afterEach(() => {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  });

  it('installs both providers with the expected hook structure and shell commands', () => {
    let fakeTime = 1765790000000;
    const manager = new HookManager({
      homeDir,
      localAppDataDir,
      nodeExecPath: 'C:\\Program Files\\nodejs\\node.exe',
      port: 43110,
      now: () => fakeTime++,
    });

    expect(manager.getStatus().map((s) => s.state)).toEqual([
      'not_installed',
      'not_installed',
    ]);

    const res = manager.install(['codex', 'antigravity']);
    expect(res.ok).toBe(true);
    expect(res.statuses.map((s) => s.state)).toEqual([
      'installed',
      'installed',
    ]);

    // Emitter copied to localAppData/agent-studio/emitter.mjs
    const installedEmitter = manager.getEmitterInstallPath();
    expect(fs.existsSync(installedEmitter)).toBe(true);

    // Check UTF-8 without BOM for both configs
    const codexRaw = fs.readFileSync(manager.getConfigPath('codex'), 'utf8');
    const agyRaw = fs.readFileSync(manager.getConfigPath('antigravity'), 'utf8');
    expect(codexRaw.charCodeAt(0)).not.toBe(0xfeff);
    expect(agyRaw.charCodeAt(0)).not.toBe(0xfeff);

    // Verify Codex's exact event structure and PowerShell invocation on Windows.
    const codexJson = JSON.parse(codexRaw) as {
      hooks: Record<string, Array<{ hooks: Array<{ type: string; command: string; timeout: number }> }>>;
    };
    const expectedCodexCmd = process.platform === 'win32'
      ? `& 'C:\\Program Files\\nodejs\\node.exe' '${installedEmitter.replaceAll("'", "''")}' --provider codex --port 43110`
      : `"C:\\Program Files\\nodejs\\node.exe" "${installedEmitter}" --provider codex --port 43110`;
    for (const eventName of CODEX_HOOK_EVENTS) {
      expect(codexJson.hooks[eventName]).toHaveLength(1);
      expect(codexJson.hooks[eventName]?.[0]?.hooks[0]).toEqual({
        type: 'command',
        command: expectedCodexCmd,
        timeout: eventName === 'SessionEnd' ? 3 : 5,
      });
    }

    // Verify Antigravity exact flat vs matcher-grouped structure
    const agyJson = JSON.parse(agyRaw) as Record<string, Record<string, unknown[]>>;
    const expectedAgyCmd = `"C:\\Program Files\\nodejs\\node.exe" "${installedEmitter}" --provider antigravity --port 43110`;
    const studioEntry = agyJson['agent-studio'];
    expect(studioEntry).toBeDefined();

    for (const eventName of ANTIGRAVITY_FLAT_EVENTS) {
      expect(studioEntry?.[eventName]).toEqual([
        { type: 'command', command: expectedAgyCmd, timeout: 5 },
      ]);
    }
    for (const eventName of ANTIGRAVITY_MATCHER_EVENTS) {
      expect(studioEntry?.[eventName]).toEqual([
        {
          matcher: '*',
          hooks: [{ type: 'command', command: expectedAgyCmd, timeout: 5 }],
        },
      ]);
    }
  });

  it('is idempotent, preserves unrelated hooks, creates .bak backups, and uninstalls cleanly', () => {
    const codexPath = path.join(homeDir, '.codex', 'hooks.json');
    const agyPath = path.join(homeDir, '.gemini', 'config', 'hooks.json');
    fs.mkdirSync(path.dirname(codexPath), { recursive: true });
    fs.mkdirSync(path.dirname(agyPath), { recursive: true });

    fs.writeFileSync(
      codexPath,
      JSON.stringify(
        {
          customTopLevel: true,
          hooks: {
            SessionStart: [
              {
                hooks: [
                  {
                    type: 'command',
                    command: 'echo existing-codex-hook',
                    timeout: 3,
                  },
                ],
              },
            ],
            CustomEvent: [{ hooks: [{ type: 'command', command: 'echo keep' }] }],
          },
        },
        null,
        2,
      ),
      'utf8',
    );

    fs.writeFileSync(
      agyPath,
      JSON.stringify(
        {
          'my-other-plugin': {
            SessionStart: [{ type: 'command', command: 'echo keep-agy' }],
          },
        },
        null,
        2,
      ),
      'utf8',
    );

    let tick = 1000;
    const manager = new HookManager({
      homeDir,
      localAppDataDir,
      now: () => ++tick,
    });

    // Install twice to verify idempotency
    expect(manager.install(['codex', 'antigravity']).ok).toBe(true);
    expect(manager.install(['codex', 'antigravity']).ok).toBe(true);

    // Backups created
    const codexBackups = fs
      .readdirSync(path.dirname(codexPath))
      .filter((f) => f.startsWith('hooks.json.bak-'));
    const agyBackups = fs
      .readdirSync(path.dirname(agyPath))
      .filter((f) => f.startsWith('hooks.json.bak-'));
    expect(codexBackups.length).toBeGreaterThanOrEqual(2);
    expect(agyBackups.length).toBeGreaterThanOrEqual(2);

    // Check SessionStart has exactly 2 groups (user's + 1 agent-studio, not duplicated)
    const codexAfterInstall = JSON.parse(fs.readFileSync(codexPath, 'utf8')) as {
      customTopLevel: boolean;
      hooks: Record<string, unknown[]>;
    };
    expect(codexAfterInstall.customTopLevel).toBe(true);
    expect(codexAfterInstall.hooks.SessionStart).toHaveLength(2);
    expect(codexAfterInstall.hooks.CustomEvent).toHaveLength(1);

    const agyAfterInstall = JSON.parse(fs.readFileSync(agyPath, 'utf8')) as Record<
      string,
      unknown
    >;
    expect(agyAfterInstall['my-other-plugin']).toBeDefined();
    expect(agyAfterInstall['agent-studio']).toBeDefined();

    // Uninstall removes only agent-studio entries and leaves unrelated hooks intact
    const uninstallRes = manager.uninstall(['codex', 'antigravity']);
    expect(uninstallRes.ok).toBe(true);
    expect(uninstallRes.statuses.map((s) => s.state)).toEqual([
      'not_installed',
      'not_installed',
    ]);

    const codexAfterUninstall = JSON.parse(
      fs.readFileSync(codexPath, 'utf8'),
    ) as {
      customTopLevel: boolean;
      hooks: Record<string, unknown[]>;
    };
    expect(codexAfterUninstall.customTopLevel).toBe(true);
    expect(codexAfterUninstall.hooks.SessionStart).toHaveLength(1);
    expect(codexAfterUninstall.hooks.CustomEvent).toHaveLength(1);
    expect(codexAfterUninstall.hooks.PreToolUse).toBeUndefined();

    const agyAfterUninstall = JSON.parse(
      fs.readFileSync(agyPath, 'utf8'),
    ) as Record<string, unknown>;
    expect(agyAfterUninstall['my-other-plugin']).toBeDefined();
    expect(agyAfterUninstall['agent-studio']).toBeUndefined();
  });

  it('refuses to overwrite corrupt JSON and reports an error status', () => {
    const codexPath = path.join(homeDir, '.codex', 'hooks.json');
    fs.mkdirSync(path.dirname(codexPath), { recursive: true });
    const corruptContent = '{ "hooks": [ broken json ';
    fs.writeFileSync(codexPath, corruptContent, 'utf8');

    const manager = new HookManager({ homeDir, localAppDataDir });
    const status = manager.getProviderStatus('codex');
    expect(status.state).toBe('error');
    expect(status.error).toContain('Corrupt JSON');

    const installRes = manager.install(['codex']);
    expect(installRes.ok).toBe(false);
    expect(installRes.errors.codex).toContain('Corrupt JSON');
    // Corrupt file must remain untouched
    expect(fs.readFileSync(codexPath, 'utf8')).toBe(corruptContent);
  });

  it('reports live status once a provider event has been received', () => {
    let codexLastEvent: number | null = null;
    const manager = new HookManager({
      homeDir,
      localAppDataDir,
      getProviderLastEventAt: (provider) =>
        provider === 'codex' ? codexLastEvent : null,
    });

    manager.install(['codex']);
    expect(manager.getProviderStatus('codex').state).toBe('installed');

    codexLastEvent = 1765799999999;
    const liveStatus = manager.getProviderStatus('codex');
    expect(liveStatus.state).toBe('live');
    expect(liveStatus.live).toBe(true);
    expect(liveStatus.lastEventAt).toBe(1765799999999);
  });

  it('suspends installed hooks cleanly without creating backups and restores them on resume', () => {
    const codexPath = path.join(homeDir, '.codex', 'hooks.json');
    const agyPath = path.join(homeDir, '.gemini', 'config', 'hooks.json');
    fs.mkdirSync(path.dirname(codexPath), { recursive: true });
    fs.mkdirSync(path.dirname(agyPath), { recursive: true });
    fs.writeFileSync(
      codexPath,
      JSON.stringify({ hooks: { CustomEvent: [{ hooks: [{ type: 'command', command: 'echo keep' }] }] } }),
      'utf8',
    );
    fs.writeFileSync(
      agyPath,
      JSON.stringify({ 'other-plugin': { SessionStart: [{ type: 'command', command: 'echo keep' }] } }),
      'utf8',
    );

    let tick = 5000;
    const manager = new HookManager({
      homeDir,
      localAppDataDir,
      now: () => ++tick,
    });

    expect(manager.install(['codex', 'antigravity']).ok).toBe(true);
    const codexBackupsBefore = fs
      .readdirSync(path.dirname(codexPath))
      .filter((f) => f.startsWith('hooks.json.bak-')).length;
    const agyBackupsBefore = fs
      .readdirSync(path.dirname(agyPath))
      .filter((f) => f.startsWith('hooks.json.bak-')).length;

    // Suspend removes agent-studio entries, preserves unrelated hooks, and writes suspended state
    expect(manager.suspend()).toEqual(['codex', 'antigravity']);
    expect(manager.getStatus().map((s) => s.installed)).toEqual([false, false]);
    expect(fs.existsSync(manager.getSuspendedStatePath())).toBe(true);

    // Calling suspend again is idempotent and must keep the saved suspended list
    expect(manager.suspend()).toEqual([]);
    expect(JSON.parse(fs.readFileSync(manager.getSuspendedStatePath(), 'utf8'))).toEqual({
      providers: ['codex', 'antigravity'],
    });

    // Unrelated hooks stay intact
    expect(JSON.parse(fs.readFileSync(codexPath, 'utf8')).hooks.CustomEvent).toHaveLength(1);
    expect(JSON.parse(fs.readFileSync(agyPath, 'utf8'))['other-plugin']).toBeDefined();

    // Resume restores both providers and removes the suspended state file
    expect(manager.resume()).toEqual(['codex', 'antigravity']);
    expect(manager.getStatus().map((s) => s.installed)).toEqual([true, true]);
    expect(fs.existsSync(manager.getSuspendedStatePath())).toBe(false);

    // Neither suspend nor resume should create .bak-* clutter
    expect(
      fs.readdirSync(path.dirname(codexPath)).filter((f) => f.startsWith('hooks.json.bak-')).length,
    ).toBe(codexBackupsBefore);
    expect(
      fs.readdirSync(path.dirname(agyPath)).filter((f) => f.startsWith('hooks.json.bak-')).length,
    ).toBe(agyBackupsBefore);
  });

  it('does not revive a provider that was manually uninstalled while suspended', () => {
    const manager = new HookManager({ homeDir, localAppDataDir });
    expect(manager.install(['codex', 'antigravity']).ok).toBe(true);
    expect(manager.suspend()).toEqual(['codex', 'antigravity']);

    // User explicitly uninstalls codex before resuming
    expect(manager.uninstall(['codex']).ok).toBe(true);

    expect(manager.resume()).toEqual(['antigravity']);
    expect(manager.getProviderStatus('codex').installed).toBe(false);
    expect(manager.getProviderStatus('antigravity').installed).toBe(true);
  });

  it('does nothing on suspend/resume when no hooks are installed', () => {
    const manager = new HookManager({ homeDir, localAppDataDir });
    expect(manager.suspend()).toEqual([]);
    expect(fs.existsSync(manager.getSuspendedStatePath())).toBe(false);
    expect(manager.resume()).toEqual([]);
  });
});
