import { describe, expect, it } from 'vitest';
import {
  DEFAULT_STALE_TTL_MS,
  SessionStore,
} from '../server/sessionStore.ts';
import type { AgentEvent } from '../shared/protocol.ts';

function makeEvent(overrides: Partial<AgentEvent> = {}): AgentEvent {
  return {
    version: 1,
    provider: 'codex',
    sessionId: 'sess-1',
    agentId: 'main',
    projectId: 'D:\\Projects\\agent-studio',
    projectLabel: 'agent-studio',
    kind: 'upsert',
    state: 'coding',
    activity: 'edit',
    toolName: 'edit_file',
    summary: 'Editing server/index.ts',
    occurredAt: 1_000_000,
    ...overrides,
  };
}

describe('SessionStore', () => {
  it('uses the same project ID on insert and update without changing the display label', () => {
    const store = new SessionStore();
    const initial = store.applyEvent(makeEvent({ projectId: 'd:/Team/MyRepo/', projectLabel: 'MyRepo' }));
    expect(initial.upserted).toMatchObject({ projectId: 'D:\\team\\myrepo', projectLabel: 'MyRepo' });
    store.applyEvent(makeEvent({ projectId: 'D:\\TEAM\\MyRepo', projectLabel: 'MyRepo', occurredAt: 1000001 }));
    expect(store.getSnapshot().sessions.map(s => s.projectId)).toEqual(['D:\\team\\myrepo']);
  });

  it('handles upsert, touch, state transitions, division routing, and end lifecycle', () => {
    const store = new SessionStore();

    const first = store.applyEvent(
      makeEvent({
        state: 'planning',
        activity: 'plan',
        occurredAt: 1000,
      }),
      1000,
    );
    expect(first.changed).toBe(true);
    expect(first.upserted).toMatchObject({
      key: 'codex:sess-1:main',
      state: 'planning',
      activity: 'plan',
      division: 'planning',
      startedAt: 1000,
      stateChangedAt: 1000,
    });
    expect(first.upserted?.history).toHaveLength(1);

    // Touch keeps state and does not duplicate history entry
    const touched = store.applyEvent(
      makeEvent({
        kind: 'touch',
        state: undefined,
        activity: undefined,
        occurredAt: 2000,
      }),
      2000,
    );
    expect(touched.changed).toBe(true);
    expect(touched.upserted?.state).toBe('planning');
    expect(touched.upserted?.lastSeenAt).toBe(2000);
    expect(touched.upserted?.history).toHaveLength(1);

    // Move to QA division on test run
    const qa = store.applyEvent(
      makeEvent({
        state: 'running',
        activity: 'test',
        toolName: 'run_command',
        summary: 'Running vitest',
        occurredAt: 3000,
      }),
      3000,
    );
    expect(qa.upserted?.division).toBe('qa');
    expect(qa.upserted?.stateChangedAt).toBe(3000);
    expect(qa.upserted?.history).toHaveLength(2);

    // End removes the session
    const ended = store.applyEvent(
      makeEvent({
        kind: 'end',
        occurredAt: 4000,
      }),
      4000,
    );
    expect(ended.changed).toBe(true);
    expect(ended.removedKeys).toEqual(['codex:sess-1:main']);
    expect(store.getSnapshot(4000).sessions).toHaveLength(0);
  });

  it('rejects out-of-order occurredAt events', () => {
    const store = new SessionStore();

    store.applyEvent(
      makeEvent({
        state: 'coding',
        activity: 'edit',
        occurredAt: 5000,
      }),
      5000,
    );

    const stale = store.applyEvent(
      makeEvent({
        state: 'idle',
        activity: 'idle',
        occurredAt: 4999,
      }),
      5100,
    );

    expect(stale.changed).toBe(false);
    expect(store.getSession('codex:sess-1:main')?.state).toBe('coding');
    expect(store.getSession('codex:sess-1:main')?.lastOccurredAt).toBe(5000);
  });

  it('caps per-agent activity history ring buffer at 50 entries', () => {
    const store = new SessionStore();

    for (let i = 1; i <= 75; i += 1) {
      store.applyEvent(
        makeEvent({
          summary: `Step ${i}`,
          occurredAt: i * 100,
        }),
        i * 100,
      );
    }

    const session = store.getSession('codex:sess-1:main');
    expect(session?.history).toHaveLength(50);
    expect(session?.history[0]?.summary).toBe('Step 26');
    expect(session?.history[49]?.summary).toBe('Step 75');
  });

  it('links sub-agents to parent and cleans them up on parent end or dismiss', () => {
    const store = new SessionStore();

    store.applyEvent(
      makeEvent({
        provider: 'antigravity',
        sessionId: 'conv-1',
        agentId: 'main',
        occurredAt: 1000,
      }),
      1000,
    );
    store.applyEvent(
      makeEvent({
        provider: 'antigravity',
        sessionId: 'conv-1',
        agentId: 'sub-1',
        parentAgentId: 'main',
        state: 'thinking',
        activity: 'subagent',
        occurredAt: 1100,
      }),
      1100,
    );
    store.applyEvent(
      makeEvent({
        provider: 'antigravity',
        sessionId: 'conv-1',
        agentId: 'sub-2',
        parentAgentId: 'main',
        state: 'thinking',
        activity: 'subagent',
        occurredAt: 1200,
      }),
      1200,
    );

    expect(store.getSnapshot().sessions).toHaveLength(3);

    const endParent = store.applyEvent(
      makeEvent({
        provider: 'antigravity',
        sessionId: 'conv-1',
        agentId: 'main',
        kind: 'end',
        occurredAt: 2000,
      }),
      2000,
    );

    expect(endParent.removedKeys).toHaveLength(3);
    expect(endParent.removedKeys).toContain('antigravity:conv-1:main');
    expect(endParent.removedKeys).toContain('antigravity:conv-1:sub-1');
    expect(endParent.removedKeys).toContain('antigravity:conv-1:sub-2');
    expect(store.getSnapshot().sessions).toHaveLength(0);

    // Also verify manual dismiss cleans up children
    store.applyEvent(makeEvent({ agentId: 'main', occurredAt: 3000 }), 3000);
    store.applyEvent(
      makeEvent({ agentId: 'sub-a', parentAgentId: 'main', occurredAt: 3100 }),
      3100,
    );
    const dismissed = store.dismiss('codex:sess-1:main');
    expect(dismissed).toEqual(['codex:sess-1:main', 'codex:sess-1:sub-a']);
    expect(store.getSnapshot().sessions).toHaveLength(0);
  });

  it('expires stale sessions after 30 minutes of inactivity', () => {
    const store = new SessionStore();

    store.applyEvent(makeEvent({ sessionId: 'old', occurredAt: 1000 }), 1000);
    store.applyEvent(
      makeEvent({ sessionId: 'fresh', occurredAt: 1000 + DEFAULT_STALE_TTL_MS - 5000 }),
      1000 + DEFAULT_STALE_TTL_MS - 5000,
    );

    const expired = store.expireStale(1000 + DEFAULT_STALE_TTL_MS);
    expect(expired).toEqual(['codex:old:main']);
    expect(store.getSnapshot().sessions.map((s) => s.sessionId)).toEqual([
      'fresh',
    ]);
  });

  it('tracks providerLastEventAt for real hook providers only', () => {
    const store = new SessionStore();
    expect(store.getAllProviderLastEventAt()).toEqual({
      codex: null,
      antigravity: null,
    });

    store.applyEvent(makeEvent({ provider: 'demo', occurredAt: 1000 }), 1000);
    expect(store.getAllProviderLastEventAt()).toEqual({
      codex: null,
      antigravity: null,
    });

    store.applyEvent(makeEvent({ provider: 'codex', occurredAt: 2000 }), 2500);
    store.applyEvent(
      makeEvent({ provider: 'antigravity', occurredAt: 3000 }),
      3500,
    );
    expect(store.getAllProviderLastEventAt()).toEqual({
      codex: 2500,
      antigravity: 3500,
    });
  });

  it('tracks and resets per-provider usage turns and toolCalls for HP bars', () => {
    const store = new SessionStore();
    store.applyEvent(
      makeEvent({
        provider: 'codex',
        state: 'coding',
        toolName: 'edit_file',
        occurredAt: 1000,
      }),
      1000,
    );
    store.applyEvent(
      makeEvent({
        provider: 'antigravity',
        sessionId: 'ag-1',
        state: 'planning',
        toolName: 'update_plan',
        occurredAt: 2000,
      }),
      2000,
    );

    const usage = store.getProviderUsage();
    expect(usage.codex.turns).toBe(1);
    expect(usage.codex.toolCalls).toBe(1);
    expect(usage.antigravity.turns).toBe(1);
    expect(usage.antigravity.toolCalls).toBe(1);

    store.resetProviderUsage('codex', 5000);
    const afterReset = store.getProviderUsage();
    expect(afterReset.codex.turns).toBe(0);
    expect(afterReset.codex.toolCalls).toBe(0);
    expect(afterReset.codex.windowStartedAt).toBe(5000);
    expect(afterReset.antigravity.turns).toBe(1);
  });
});
