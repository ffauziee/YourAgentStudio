import type { LayoutState } from './layoutSchema.ts';

export const PROVIDERS = ['codex', 'antigravity', 'demo'] as const;
export type Provider = (typeof PROVIDERS)[number];

export const HOOK_PROVIDERS = ['codex', 'antigravity'] as const;
export type HookProvider = (typeof HOOK_PROVIDERS)[number];

export const AGENT_EVENT_KINDS = ['upsert', 'touch', 'end'] as const;
export type AgentEventKind = (typeof AGENT_EVENT_KINDS)[number];

export const AGENT_STATES = [
  'idle',
  'thinking',
  'planning',
  'researching',
  'coding',
  'running',
  'waiting',
  'success',
  'failure',
] as const;
export type AgentState = (typeof AGENT_STATES)[number];

export const AGENT_ACTIVITIES = [
  'idle',
  'think',
  'plan',
  'read',
  'edit',
  'command',
  'test',
  'build',
  'commit',
  'install',
  'permission',
  'user_input',
  'subagent',
  'tool',
] as const;
export type AgentActivity = (typeof AGENT_ACTIVITIES)[number];

export const DIVISIONS = ['planning', 'dev', 'qa', 'lounge'] as const;
export type Division = (typeof DIVISIONS)[number];

export interface AgentEvent {
  version: 1;
  provider: Provider;
  sessionId: string;
  agentId: string;
  parentAgentId?: string;
  projectId: string;
  projectLabel: string;
  modelName?: string;
  kind: AgentEventKind;
  state?: AgentState;
  activity?: AgentActivity;
  toolName?: string;
  summary?: string;
  occurredAt: number;
}

export interface ActivityLogEntry {
  id: string;
  occurredAt: number;
  kind: AgentEventKind;
  state: AgentState;
  activity: AgentActivity;
  toolName?: string;
  summary?: string;
}

export interface AgentSessionSnapshot {
  key: string;
  provider: Provider;
  sessionId: string;
  agentId: string;
  parentAgentId?: string;
  projectId: string;
  projectLabel: string;
  modelName?: string;
  state: AgentState;
  activity: AgentActivity;
  division: Division;
  toolName?: string;
  summary?: string;
  startedAt: number;
  stateChangedAt: number;
  lastSeenAt: number;
  lastOccurredAt: number;
  history: ActivityLogEntry[];
}

export type HookInstallState = 'not_installed' | 'installed' | 'live' | 'error';

export interface HookProviderStatus {
  provider: HookProvider;
  installed: boolean;
  live: boolean;
  state: HookInstallState;
  configPath: string;
  emitterPath: string;
  lastEventAt: number | null;
  error?: string;
}

export interface ProviderUsageMetrics {
  turns: number;
  toolCalls: number;
  windowStartedAt: number;
}

export interface AccountUsageWindow {
  usedPercent: number;
  durationMinutes: number | null;
  resetsAt: number | null;
}

export interface AccountUsageLimits {
  primary: AccountUsageWindow | null;
  secondary: AccountUsageWindow | null;
}

export type CodexUsageWindow = AccountUsageWindow;
export type CodexUsageLimits = AccountUsageLimits;
export type GeminiUsageWindow = AccountUsageWindow;
export type GeminiUsageLimits = AccountUsageLimits;

export interface StudioSnapshot {
  serverTime: number;
  sessions: AgentSessionSnapshot[];
  providerLastEventAt: Record<HookProvider, number | null>;
  providerUsage?: Record<HookProvider, ProviderUsageMetrics>;
}

export type WsMessage =
  | { type: 'snapshot'; snapshot: StudioSnapshot; layout: LayoutState }
  | { type: 'layout'; layout: LayoutState }
  | {
      type: 'upsert';
      session: AgentSessionSnapshot;
      providerLastEventAt: Record<HookProvider, number | null>;
      providerUsage?: Record<HookProvider, ProviderUsageMetrics>;
    }
  | { type: 'remove'; key: string }
  | { type: 'ping'; serverTime: number };

const PROVIDER_SET = new Set<string>(PROVIDERS);
const EVENT_KIND_SET = new Set<string>(AGENT_EVENT_KINDS);
const STATE_SET = new Set<string>(AGENT_STATES);
const ACTIVITY_SET = new Set<string>(AGENT_ACTIVITIES);

const MAX_SUMMARY_LENGTH = 240;

/** Match Windows workspace paths across providers without folding POSIX paths or opaque IDs. */
export function normalizeProjectId(projectId: string): string {
  const drive = /^[a-z]:[\\/]/i.test(projectId);
  const unc = /^\\\\[^\\/?]+[\\/]+[^\\/]+/.test(projectId);
  if (!drive && !unc) return projectId;

  const prefix = drive ? projectId.slice(0, 2).toUpperCase() + '\\' : '\\\\';
  const parts = projectId.slice(2).split(/[\\/]+/).filter(Boolean);
  return prefix + parts.join('\\').toLowerCase();
}

export function makeSessionKey(
  provider: Provider,
  sessionId: string,
  agentId: string,
): string {
  return `${provider}:${sessionId}:${agentId}`;
}

export function resolveDivision(
  state: AgentState,
  activity: AgentActivity,
): Division {
  if (state === 'planning' || activity === 'plan') {
    return 'planning';
  }
  if (
    (state === 'running' || state === 'success' || state === 'failure') &&
    (activity === 'test' || activity === 'build')
  ) {
    return 'qa';
  }
  return 'dev';
}

function readRequiredString(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function readOptionalString(
  value: unknown,
  maxLength?: number,
): { ok: true; value?: string } | { ok: false } {
  if (value === undefined) {
    return { ok: true };
  }
  if (typeof value !== 'string') {
    return { ok: false };
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return { ok: true };
  }
  if (maxLength !== undefined && trimmed.length > maxLength) {
    return { ok: true, value: trimmed.slice(0, maxLength) };
  }
  return { ok: true, value: trimmed };
}

export function parseAgentEvent(raw: unknown): AgentEvent | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return null;
  }

  const record = raw as Record<string, unknown>;

  if (record.version !== 1) {
    return null;
  }

  if (typeof record.provider !== 'string' || !PROVIDER_SET.has(record.provider)) {
    return null;
  }

  if (typeof record.kind !== 'string' || !EVENT_KIND_SET.has(record.kind)) {
    return null;
  }

  const sessionId = readRequiredString(record.sessionId);
  const agentId = readRequiredString(record.agentId);
  const projectId = readRequiredString(record.projectId);
  const projectLabel = readRequiredString(record.projectLabel);
  if (!sessionId || !agentId || !projectId || !projectLabel) {
    return null;
  }

  if (
    typeof record.occurredAt !== 'number' ||
    !Number.isFinite(record.occurredAt) ||
    record.occurredAt < 0
  ) {
    return null;
  }

  let state: AgentState | undefined;
  if (record.state !== undefined) {
    if (typeof record.state !== 'string' || !STATE_SET.has(record.state)) {
      return null;
    }
    state = record.state as AgentState;
  }

  let activity: AgentActivity | undefined;
  if (record.activity !== undefined) {
    if (
      typeof record.activity !== 'string' ||
      !ACTIVITY_SET.has(record.activity)
    ) {
      return null;
    }
    activity = record.activity as AgentActivity;
  }

  const parentAgentId = readOptionalString(record.parentAgentId);
  const modelName = readOptionalString(record.modelName);
  const toolName = readOptionalString(record.toolName);
  const summary = readOptionalString(record.summary, MAX_SUMMARY_LENGTH);

  if (!parentAgentId.ok || !modelName.ok || !toolName.ok || !summary.ok) {
    return null;
  }

  const event: AgentEvent = {
    version: 1,
    provider: record.provider as Provider,
    sessionId,
    agentId,
    projectId,
    projectLabel,
    kind: record.kind as AgentEventKind,
    occurredAt: record.occurredAt,
  };

  if (parentAgentId.value !== undefined) {
    event.parentAgentId = parentAgentId.value;
  }
  if (modelName.value !== undefined) {
    event.modelName = modelName.value;
  }
  if (state !== undefined) {
    event.state = state;
  }
  if (activity !== undefined) {
    event.activity = activity;
  }
  if (toolName.value !== undefined) {
    event.toolName = toolName.value;
  }
  if (summary.value !== undefined) {
    event.summary = summary.value;
  }

  return event;
}
