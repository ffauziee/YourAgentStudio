import {
  makeSessionKey,
  normalizeProjectId,
  resolveDivision,
  type ActivityLogEntry,
  type AgentActivity,
  type AgentEvent,
  type AgentSessionSnapshot,
  type AgentState,
  type HookProvider,
  type ProviderUsageMetrics,
  type StudioSnapshot,
} from '../shared/protocol.ts';

export const DEFAULT_HISTORY_LIMIT = 50;
export const DEFAULT_STALE_TTL_MS = 30 * 60 * 1000; // 30 minutes

export interface SessionStoreOptions {
  historyLimit?: number;
  staleTtlMs?: number;
}

export interface SessionApplyResult {
  changed: boolean;
  upserted?: AgentSessionSnapshot;
  removedKeys: string[];
}

export class SessionStore {
  private readonly sessions = new Map<string, AgentSessionSnapshot>();
  private readonly providerLastEventAt: Record<HookProvider, number | null> = {
    codex: null,
    antigravity: null,
  };
  private readonly providerUsage: Record<HookProvider, ProviderUsageMetrics>;
  private readonly historyLimit: number;
  private readonly staleTtlMs: number;
  private logSequence = 0;

  constructor(options: SessionStoreOptions = {}) {
    this.historyLimit = options.historyLimit ?? DEFAULT_HISTORY_LIMIT;
    this.staleTtlMs = options.staleTtlMs ?? DEFAULT_STALE_TTL_MS;
    const now = Date.now();
    this.providerUsage = {
      codex: { turns: 0, toolCalls: 0, windowStartedAt: now },
      antigravity: { turns: 0, toolCalls: 0, windowStartedAt: now },
    };
  }

  public getProviderUsage(): Record<HookProvider, ProviderUsageMetrics> {
    return {
      codex: { ...this.providerUsage.codex },
      antigravity: { ...this.providerUsage.antigravity },
    };
  }

  public resetProviderUsage(provider?: HookProvider, nowMs = Date.now()): void {
    if (provider) {
      this.providerUsage[provider] = {
        turns: 0,
        toolCalls: 0,
        windowStartedAt: nowMs,
      };
      return;
    }
    this.providerUsage.codex = { turns: 0, toolCalls: 0, windowStartedAt: nowMs };
    this.providerUsage.antigravity = { turns: 0, toolCalls: 0, windowStartedAt: nowMs };
  }

  public getProviderLastEventAt(provider: HookProvider): number | null {
    return this.providerLastEventAt[provider];
  }

  public getAllProviderLastEventAt(): Record<HookProvider, number | null> {
    return {
      codex: this.providerLastEventAt.codex,
      antigravity: this.providerLastEventAt.antigravity,
    };
  }

  public getSession(key: string): AgentSessionSnapshot | undefined {
    const found = this.sessions.get(key);
    return found ? this.cloneSession(found) : undefined;
  }

  public getSnapshot(nowMs = Date.now()): StudioSnapshot {
    const list = Array.from(this.sessions.values())
      .map((s) => this.cloneSession(s))
      .sort((a, b) => {
        if (a.startedAt !== b.startedAt) {
          return a.startedAt - b.startedAt;
        }
        return a.key.localeCompare(b.key);
      });

    return {
      serverTime: nowMs,
      sessions: list,
      providerLastEventAt: this.getAllProviderLastEventAt(),
      providerUsage: this.getProviderUsage(),
    };
  }

  public applyEvent(
    event: AgentEvent,
    nowMs = Date.now(),
  ): SessionApplyResult {
    if (event.provider === 'codex' || event.provider === 'antigravity') {
      const prev = this.providerLastEventAt[event.provider];
      if (prev === null || event.occurredAt >= prev) {
        this.providerLastEventAt[event.provider] = nowMs;
      }
      if (event.kind === 'upsert') {
        const usage = this.providerUsage[event.provider];
        if (event.toolName) {
          usage.toolCalls += 1;
        }
        if (
          event.state === 'planning' ||
          event.state === 'coding' ||
          event.state === 'running' ||
          event.state === 'researching' ||
          event.state === 'thinking'
        ) {
          usage.turns += 1;
        }
      }
    }

    const key = makeSessionKey(event.provider, event.sessionId, event.agentId);
    const existing = this.sessions.get(key);

    if (existing && event.occurredAt < existing.lastOccurredAt) {
      return { changed: false, removedKeys: [] };
    }

    if (event.kind === 'end') {
      const removedKeys = this.removeWithChildren(key);
      return {
        changed: removedKeys.length > 0,
        removedKeys,
      };
    }

    const projectId = normalizeProjectId(event.projectId);
    if (existing) {
      const nextState: AgentState = event.state ?? existing.state;
      const nextActivity: AgentActivity = event.activity ?? existing.activity;
      const stateChanged = nextState !== existing.state;

      existing.projectId = projectId;
      existing.projectLabel = event.projectLabel;
      if (event.parentAgentId !== undefined) {
        existing.parentAgentId = event.parentAgentId;
      }
      if (event.modelName !== undefined) {
        existing.modelName = event.modelName;
      }
      if (event.toolName !== undefined) {
        existing.toolName = event.toolName;
      } else if (nextState === 'idle') {
        delete existing.toolName;
      }
      if (event.summary !== undefined) {
        existing.summary = event.summary;
      }

      existing.state = nextState;
      existing.activity = nextActivity;
      existing.division = resolveDivision(nextState, nextActivity);
      if (stateChanged) {
        existing.stateChangedAt = event.occurredAt;
      }
      existing.lastSeenAt = nowMs;
      existing.lastOccurredAt = event.occurredAt;

      if (event.kind === 'upsert' || stateChanged) {
        this.appendHistory(existing, {
          id: this.nextLogId(event.occurredAt),
          occurredAt: event.occurredAt,
          kind: event.kind,
          state: nextState,
          activity: nextActivity,
          ...(event.toolName ? { toolName: event.toolName } : {}),
          ...(event.summary ? { summary: event.summary } : {}),
        });
      }

      return {
        changed: true,
        upserted: this.cloneSession(existing),
        removedKeys: [],
      };
    }

    const initialState: AgentState = event.state ?? 'idle';
    const initialActivity: AgentActivity = event.activity ?? 'idle';
    const created: AgentSessionSnapshot = {
      key,
      provider: event.provider,
      sessionId: event.sessionId,
      agentId: event.agentId,
      ...(event.parentAgentId ? { parentAgentId: event.parentAgentId } : {}),
      projectId,
      projectLabel: event.projectLabel,
      ...(event.modelName ? { modelName: event.modelName } : {}),
      state: initialState,
      activity: initialActivity,
      division: resolveDivision(initialState, initialActivity),
      ...(event.toolName ? { toolName: event.toolName } : {}),
      ...(event.summary ? { summary: event.summary } : {}),
      startedAt: event.occurredAt,
      stateChangedAt: event.occurredAt,
      lastSeenAt: nowMs,
      lastOccurredAt: event.occurredAt,
      history: [],
    };

    this.appendHistory(created, {
      id: this.nextLogId(event.occurredAt),
      occurredAt: event.occurredAt,
      kind: event.kind,
      state: initialState,
      activity: initialActivity,
      ...(event.toolName ? { toolName: event.toolName } : {}),
      ...(event.summary ? { summary: event.summary } : {}),
    });

    this.sessions.set(key, created);
    return {
      changed: true,
      upserted: this.cloneSession(created),
      removedKeys: [],
    };
  }

  public dismiss(key: string): string[] {
    return this.removeWithChildren(key);
  }

  public expireStale(nowMs = Date.now()): string[] {
    const expiredRoots: string[] = [];
    for (const [key, session] of this.sessions.entries()) {
      if (nowMs - session.lastSeenAt >= this.staleTtlMs) {
        expiredRoots.push(key);
      }
    }

    const removed = new Set<string>();
    for (const key of expiredRoots) {
      for (const removedKey of this.removeWithChildren(key)) {
        removed.add(removedKey);
      }
    }
    return Array.from(removed);
  }

  private removeWithChildren(key: string): string[] {
    const target = this.sessions.get(key);
    if (!target) {
      return [];
    }

    const removedKeys: string[] = [key];
    this.sessions.delete(key);

    for (const [candidateKey, candidate] of this.sessions.entries()) {
      if (
        candidate.provider === target.provider &&
        candidate.sessionId === target.sessionId &&
        candidate.parentAgentId === target.agentId
      ) {
        this.sessions.delete(candidateKey);
        removedKeys.push(candidateKey);
      }
    }

    return removedKeys;
  }

  private appendHistory(
    session: AgentSessionSnapshot,
    entry: ActivityLogEntry,
  ): void {
    session.history.push(entry);
    if (session.history.length > this.historyLimit) {
      session.history.splice(0, session.history.length - this.historyLimit);
    }
  }

  private nextLogId(occurredAt: number): string {
    this.logSequence += 1;
    return `${occurredAt}-${this.logSequence}`;
  }

  private cloneSession(session: AgentSessionSnapshot): AgentSessionSnapshot {
    return {
      ...session,
      history: session.history.map((item) => ({ ...item })),
    };
  }
}
