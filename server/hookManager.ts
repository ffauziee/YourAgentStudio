import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  HOOK_PROVIDERS,
  type HookProvider,
  type HookProviderStatus,
} from '../shared/protocol.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_SOURCE_EMITTER = path.resolve(__dirname, '../hooks/emitter.mjs');

export const CODEX_HOOK_EVENTS = [
  'SessionStart',
  'SessionEnd',
  'UserPromptSubmit',
  'PreToolUse',
  'PermissionRequest',
  'PostToolUse',
  'Stop',
  'SubagentStart',
  'SubagentStop',
] as const;

export const ANTIGRAVITY_FLAT_EVENTS = [
  'SessionStart',
  'PreInvocation',
  'PostInvocation',
  'Stop',
] as const;

export const ANTIGRAVITY_MATCHER_EVENTS = [
  'PreToolUse',
  'PostToolUse',
] as const;

const ANTIGRAVITY_HOOK_KEY = 'agent-studio';
const DEFAULT_HOOK_TIMEOUT_SEC = 5;
const CODEX_SESSION_END_TIMEOUT_SEC = 3;

export interface HookManagerOptions {
  homeDir?: string;
  localAppDataDir?: string;
  sourceEmitterPath?: string;
  nodeExecPath?: string;
  port?: number;
  getProviderLastEventAt?: (provider: HookProvider) => number | null;
  now?: () => number;
}

export interface HookMutationResult {
  ok: boolean;
  statuses: HookProviderStatus[];
  errors: Partial<Record<HookProvider, string>>;
}

interface JsonReadResult {
  exists: boolean;
  data: Record<string, unknown>;
  error?: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function stripBom(content: string): string {
  return content.charCodeAt(0) === 0xfeff ? content.slice(1) : content;
}

function isAgentStudioCommand(command: unknown): boolean {
  if (typeof command !== 'string') {
    return false;
  }
  const lower = command.toLowerCase();
  return lower.includes('agent-studio') && lower.includes('emitter.mjs');
}

function isAgentStudioHandler(entry: unknown): boolean {
  return isRecord(entry) && isAgentStudioCommand(entry.command);
}

export class HookManager {
  private readonly homeDir: string;
  private readonly localAppDataDir: string;
  private readonly sourceEmitterPath: string;
  private readonly nodeExecPath: string;
  private readonly port: number;
  private readonly getProviderLastEventAt: (
    provider: HookProvider,
  ) => number | null;
  private readonly now: () => number;

  constructor(options: HookManagerOptions = {}) {
    this.homeDir = options.homeDir ?? os.homedir();
    this.localAppDataDir =
      options.localAppDataDir ??
      process.env.LOCALAPPDATA ??
      path.join(this.homeDir, 'AppData', 'Local');
    this.sourceEmitterPath = options.sourceEmitterPath ?? DEFAULT_SOURCE_EMITTER;
    this.nodeExecPath = options.nodeExecPath ?? process.execPath;
    this.port = options.port ?? 43110;
    this.getProviderLastEventAt =
      options.getProviderLastEventAt ?? (() => null);
    this.now = options.now ?? (() => Date.now());
  }

  public getEmitterInstallPath(): string {
    return path.join(this.localAppDataDir, 'agent-studio', 'emitter.mjs');
  }

  public getSuspendedStatePath(): string {
    return path.join(this.localAppDataDir, 'agent-studio', 'suspended-hooks.json');
  }

  public getConfigPath(provider: HookProvider): string {
    if (provider === 'codex') {
      return path.join(this.homeDir, '.codex', 'hooks.json');
    }
    return path.join(this.homeDir, '.gemini', 'config', 'hooks.json');
  }

  public buildHookCommand(provider: HookProvider): string {
    const emitterPath = this.getEmitterInstallPath();
    if (provider === 'codex' && process.platform === 'win32') {
      // Codex runs Windows hooks through PowerShell, where quoted executables need &.
      const node = this.nodeExecPath.replaceAll("'", "''");
      const emitter = emitterPath.replaceAll("'", "''");
      return `& '${node}' '${emitter}' --provider codex --port ${this.port}`;
    }
    return `"${this.nodeExecPath}" "${emitterPath}" --provider ${provider} --port ${this.port}`;
  }

  public getStatus(): HookProviderStatus[] {
    return HOOK_PROVIDERS.map((provider) => this.getProviderStatus(provider));
  }

  public getProviderStatus(provider: HookProvider): HookProviderStatus {
    const configPath = this.getConfigPath(provider);
    const emitterPath = this.getEmitterInstallPath();
    const lastEventAt = this.getProviderLastEventAt(provider);
    const read = this.readJsonConfig(configPath);

    if (read.error) {
      return {
        provider,
        installed: false,
        live: false,
        state: 'error',
        configPath,
        emitterPath,
        lastEventAt,
        error: read.error,
      };
    }

    const installed =
      read.exists &&
      fs.existsSync(emitterPath) &&
      (provider === 'codex'
        ? this.isCodexInstalled(read.data)
        : this.isAntigravityInstalled(read.data));

    const live = installed && lastEventAt !== null;
    const state = live ? 'live' : installed ? 'installed' : 'not_installed';

    return {
      provider,
      installed,
      live,
      state,
      configPath,
      emitterPath,
      lastEventAt,
    };
  }

  public install(
    providers: readonly HookProvider[] = HOOK_PROVIDERS,
  ): HookMutationResult {
    const errors: Partial<Record<HookProvider, string>> = {};

    try {
      this.copyEmitterToLocalAppData();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Failed to install emitter.mjs';
      for (const provider of providers) {
        errors[provider] = msg;
      }
      return {
        ok: false,
        statuses: this.getStatus(),
        errors,
      };
    }

    const installedProviders: HookProvider[] = [];
    for (const provider of providers) {
      try {
        if (provider === 'codex') {
          this.installCodex();
        } else {
          this.installAntigravity();
        }
        installedProviders.push(provider);
      } catch (err) {
        errors[provider] =
          err instanceof Error ? err.message : `Failed to install ${provider} hooks`;
      }
    }

    if (installedProviders.length > 0) {
      this.removeFromSuspended(installedProviders);
    }

    return {
      ok: Object.keys(errors).length === 0,
      statuses: this.getStatus(),
      errors,
    };
  }

  public uninstall(
    providers: readonly HookProvider[] = HOOK_PROVIDERS,
  ): HookMutationResult {
    const errors: Partial<Record<HookProvider, string>> = {};
    const uninstalledProviders: HookProvider[] = [];

    for (const provider of providers) {
      try {
        if (provider === 'codex') {
          this.uninstallCodex();
        } else {
          this.uninstallAntigravity();
        }
        uninstalledProviders.push(provider);
      } catch (err) {
        errors[provider] =
          err instanceof Error
            ? err.message
            : `Failed to uninstall ${provider} hooks`;
      }
    }

    if (uninstalledProviders.length > 0) {
      this.removeFromSuspended(uninstalledProviders);
    }

    return {
      ok: Object.keys(errors).length === 0,
      statuses: this.getStatus(),
      errors,
    };
  }

  /**
   * Temporarily removes currently installed Agent Studio hooks and records them so
   * the next server startup can restore them automatically without background hook flashes.
   */
  public suspend(): HookProvider[] {
    const installed = HOOK_PROVIDERS.filter(
      (provider) => this.getProviderStatus(provider).installed,
    );
    if (installed.length === 0) {
      return [];
    }

    const suspended: HookProvider[] = [];
    for (const provider of installed) {
      try {
        if (provider === 'codex') {
          this.uninstallCodex(false);
        } else {
          this.uninstallAntigravity(false);
        }
        suspended.push(provider);
      } catch {
        // Skip providers whose config cannot be updated cleanly
      }
    }

    if (suspended.length > 0) {
      const merged = Array.from(
        new Set<HookProvider>([...this.readSuspendedProviders(), ...suspended]),
      );
      this.writeSuspendedProviders(merged);
    }

    return suspended;
  }

  /**
   * Restores hooks that were automatically suspended on the previous shutdown.
   */
  public resume(): HookProvider[] {
    const pending = this.readSuspendedProviders();
    if (pending.length === 0) {
      return [];
    }

    try {
      this.copyEmitterToLocalAppData();
    } catch {
      return [];
    }

    const restored: HookProvider[] = [];
    const remaining: HookProvider[] = [];
    for (const provider of pending) {
      try {
        if (provider === 'codex') {
          this.installCodex(false);
        } else {
          this.installAntigravity(false);
        }
        restored.push(provider);
      } catch {
        remaining.push(provider);
      }
    }

    this.writeSuspendedProviders(remaining);
    return restored;
  }

  private copyEmitterToLocalAppData(): void {
    const targetPath = this.getEmitterInstallPath();
    const targetDir = path.dirname(targetPath);
    fs.mkdirSync(targetDir, { recursive: true });
    const content = fs.readFileSync(this.sourceEmitterPath, 'utf8');
    this.writeFileAtomicUtf8(targetPath, content);
  }

  private installCodex(createBackup = true): void {
    const configPath = this.getConfigPath('codex');
    const read = this.readJsonConfig(configPath);
    if (read.error) {
      throw new Error(read.error);
    }

    const root: Record<string, unknown> = { ...read.data };
    const existingHooks = isRecord(root.hooks) ? { ...root.hooks } : {};
    const command = this.buildHookCommand('codex');

    for (const eventName of CODEX_HOOK_EVENTS) {
      const cleaned = this.stripAgentStudioFromCodexEvent(
        existingHooks[eventName],
      );
      cleaned.push({
        hooks: [
          {
            type: 'command',
            command,
            timeout: eventName === 'SessionEnd'
              ? CODEX_SESSION_END_TIMEOUT_SEC
              : DEFAULT_HOOK_TIMEOUT_SEC,
          },
        ],
      });
      existingHooks[eventName] = cleaned;
    }

    root.hooks = existingHooks;
    this.backupAndWriteJson(configPath, root, read.exists, createBackup);
  }

  private uninstallCodex(createBackup = true): void {
    const configPath = this.getConfigPath('codex');
    const read = this.readJsonConfig(configPath);
    if (read.error) {
      throw new Error(read.error);
    }
    if (!read.exists) {
      return;
    }

    const root: Record<string, unknown> = { ...read.data };
    if (!isRecord(root.hooks)) {
      return;
    }

    const nextHooks: Record<string, unknown> = {};
    for (const [eventName, rawGroups] of Object.entries(root.hooks)) {
      if (Array.isArray(rawGroups)) {
        const cleaned = this.stripAgentStudioFromCodexEvent(rawGroups);
        if (cleaned.length > 0) {
          nextHooks[eventName] = cleaned;
        }
      } else {
        nextHooks[eventName] = rawGroups;
      }
    }

    root.hooks = nextHooks;
    this.backupAndWriteJson(configPath, root, true, createBackup);
  }

  private stripAgentStudioFromCodexEvent(rawGroups: unknown): unknown[] {
    if (!Array.isArray(rawGroups)) {
      return [];
    }

    const result: unknown[] = [];
    for (const group of rawGroups) {
      if (isAgentStudioHandler(group)) {
        continue;
      }
      if (isRecord(group) && Array.isArray(group.hooks)) {
        const remainingHooks = group.hooks.filter(
          (handler) => !isAgentStudioHandler(handler),
        );
        if (remainingHooks.length > 0) {
          result.push({
            ...group,
            hooks: remainingHooks,
          });
        }
        continue;
      }
      result.push(group);
    }
    return result;
  }

  private isCodexInstalled(data: Record<string, unknown>): boolean {
    if (!isRecord(data.hooks)) {
      return false;
    }

    return CODEX_HOOK_EVENTS.every((eventName) => {
      const groups = data.hooks && isRecord(data.hooks) ? data.hooks[eventName] : undefined;
      if (!Array.isArray(groups)) {
        return false;
      }
      return groups.some((group) => {
        if (isAgentStudioHandler(group)) {
          return true;
        }
        if (isRecord(group) && Array.isArray(group.hooks)) {
          return group.hooks.some((handler) => isAgentStudioHandler(handler));
        }
        return false;
      });
    });
  }

  private installAntigravity(createBackup = true): void {
    const configPath = this.getConfigPath('antigravity');
    const read = this.readJsonConfig(configPath);
    if (read.error) {
      throw new Error(read.error);
    }

    const command = this.buildHookCommand('antigravity');
    const handler = {
      type: 'command',
      command,
      timeout: DEFAULT_HOOK_TIMEOUT_SEC,
    };

    const agentStudioConfig: Record<string, unknown> = {};
    for (const eventName of ANTIGRAVITY_FLAT_EVENTS) {
      agentStudioConfig[eventName] = [{ ...handler }];
    }
    for (const eventName of ANTIGRAVITY_MATCHER_EVENTS) {
      agentStudioConfig[eventName] = [
        {
          matcher: '*',
          hooks: [{ ...handler }],
        },
      ];
    }

    const root: Record<string, unknown> = {
      ...read.data,
      [ANTIGRAVITY_HOOK_KEY]: agentStudioConfig,
    };

    this.backupAndWriteJson(configPath, root, read.exists, createBackup);
  }

  private uninstallAntigravity(createBackup = true): void {
    const configPath = this.getConfigPath('antigravity');
    const read = this.readJsonConfig(configPath);
    if (read.error) {
      throw new Error(read.error);
    }
    if (!read.exists || !(ANTIGRAVITY_HOOK_KEY in read.data)) {
      return;
    }

    const root: Record<string, unknown> = { ...read.data };
    delete root[ANTIGRAVITY_HOOK_KEY];
    this.backupAndWriteJson(configPath, root, true, createBackup);
  }

  private isAntigravityInstalled(data: Record<string, unknown>): boolean {
    const entry = data[ANTIGRAVITY_HOOK_KEY];
    if (!isRecord(entry)) {
      return false;
    }

    const flatOk = ANTIGRAVITY_FLAT_EVENTS.every((eventName) => {
      const list = entry[eventName];
      return Array.isArray(list) && list.some((h) => isAgentStudioHandler(h));
    });

    const matcherOk = ANTIGRAVITY_MATCHER_EVENTS.every((eventName) => {
      const groups = entry[eventName];
      return (
        Array.isArray(groups) &&
        groups.some(
          (g) =>
            isRecord(g) &&
            Array.isArray(g.hooks) &&
            g.hooks.some((h) => isAgentStudioHandler(h)),
        )
      );
    });

    return flatOk && matcherOk;
  }

  private readJsonConfig(configPath: string): JsonReadResult {
    if (!fs.existsSync(configPath)) {
      return { exists: false, data: {} };
    }

    let rawText: string;
    try {
      rawText = fs.readFileSync(configPath, 'utf8');
    } catch (err) {
      return {
        exists: true,
        data: {},
        error:
          err instanceof Error
            ? `Failed to read ${configPath}: ${err.message}`
            : `Failed to read ${configPath}`,
      };
    }

    const cleaned = stripBom(rawText).trim();
    if (cleaned.length === 0) {
      return { exists: true, data: {} };
    }

    try {
      const parsed: unknown = JSON.parse(cleaned);
      if (!isRecord(parsed)) {
        return {
          exists: true,
          data: {},
          error: `Invalid JSON object in ${configPath}: root must be an object`,
        };
      }
      return { exists: true, data: parsed };
    } catch (err) {
      return {
        exists: true,
        data: {},
        error:
          err instanceof Error
            ? `Corrupt JSON in ${configPath}: ${err.message}`
            : `Corrupt JSON in ${configPath}`,
      };
    }
  }

  private readSuspendedProviders(): HookProvider[] {
    const statePath = this.getSuspendedStatePath();
    if (!fs.existsSync(statePath)) {
      return [];
    }
    try {
      const parsed: unknown = JSON.parse(stripBom(fs.readFileSync(statePath, 'utf8')).trim());
      if (!isRecord(parsed) || !Array.isArray(parsed.providers)) {
        return [];
      }
      const result: HookProvider[] = [];
      for (const item of parsed.providers) {
        if ((item === 'codex' || item === 'antigravity') && !result.includes(item)) {
          result.push(item);
        }
      }
      return result;
    } catch {
      return [];
    }
  }

  private writeSuspendedProviders(providers: readonly HookProvider[]): void {
    const statePath = this.getSuspendedStatePath();
    const unique = Array.from(new Set(providers));
    if (unique.length === 0) {
      try {
        if (fs.existsSync(statePath)) {
          fs.unlinkSync(statePath);
        }
      } catch {
        // Ignore cleanup failure
      }
      return;
    }
    fs.mkdirSync(path.dirname(statePath), { recursive: true });
    this.writeFileAtomicUtf8(statePath, `${JSON.stringify({ providers: unique }, null, 2)}\n`);
  }

  private removeFromSuspended(providers: readonly HookProvider[]): void {
    const existing = this.readSuspendedProviders();
    if (existing.length === 0) {
      return;
    }
    const remaining = existing.filter((provider) => !providers.includes(provider));
    if (remaining.length !== existing.length) {
      this.writeSuspendedProviders(remaining);
    }
  }

  private backupAndWriteJson(
    configPath: string,
    data: Record<string, unknown>,
    existed: boolean,
    createBackup = true,
  ): void {
    const dir = path.dirname(configPath);
    fs.mkdirSync(dir, { recursive: true });

    if (createBackup && existed && fs.existsSync(configPath)) {
      const backupPath = `${configPath}.bak-${this.now()}`;
      fs.copyFileSync(configPath, backupPath);
    }

    const serialized = `${JSON.stringify(data, null, 2)}\n`;
    this.writeFileAtomicUtf8(configPath, serialized);
  }

  private writeFileAtomicUtf8(filePath: string, content: string): void {
    const dir = path.dirname(filePath);
    const suffix = `${process.pid}-${crypto.randomBytes(4).toString('hex')}`;
    const tempPath = path.join(dir, `.${path.basename(filePath)}.tmp-${suffix}`);

    fs.writeFileSync(tempPath, content, { encoding: 'utf8' });
    try {
      fs.renameSync(tempPath, filePath);
    } catch (err) {
      try {
        fs.unlinkSync(tempPath);
      } catch {
        // Ignore cleanup failure
      }
      throw err;
    }
  }
}
