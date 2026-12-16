import { describe, expect, it } from 'vitest';
import {
  makeSessionKey,
  normalizeProjectId,
  parseAgentEvent,
  resolveDivision,
} from '../shared/protocol.ts';

describe('normalizeProjectId', () => {
  it('normalizes drive and UNC paths while preserving roots', () => {
    expect(normalizeProjectId('d:/PROJECTS//Agent-Studio/')).toBe('D:\\projects\\agent-studio');
    expect(normalizeProjectId('d:/')).toBe('D:\\');
    expect(normalizeProjectId('\\\\Server\\Share\\Repo\\')).toBe('\\\\server\\share\\repo');
  });

  it('preserves case for POSIX paths and non-path project identifiers', () => {
    for (const id of ['/home/Repo', '/home/repo', 'standby://Agent-Studio', 'TeamA']) {
      expect(normalizeProjectId(id)).toBe(id);
    }
  });
});

describe('parseAgentEvent', () => {
  it('accepts valid minimal events for codex, antigravity, and demo', () => {
    const providers = ['codex', 'antigravity', 'demo'] as const;

    for (const provider of providers) {
      const parsed = parseAgentEvent({
        version: 1,
        provider,
        sessionId: 'sess-001',
        agentId: 'main',
        projectId: 'D:\\Projects\\agent-studio',
        projectLabel: 'agent-studio',
        kind: 'touch',
        occurredAt: 1765780000000,
      });

      expect(parsed).toEqual({
        version: 1,
        provider,
        sessionId: 'sess-001',
        agentId: 'main',
        projectId: 'D:\\Projects\\agent-studio',
        projectLabel: 'agent-studio',
        kind: 'touch',
        occurredAt: 1765780000000,
      });
    }
  });

  it('accepts a full event with optional fields and trims whitespace', () => {
    const parsed = parseAgentEvent({
      version: 1,
      provider: 'antigravity',
      sessionId: ' conv-42 ',
      agentId: ' sub-7 ',
      parentAgentId: ' main ',
      projectId: ' D:\\Projects\\demo-app ',
      projectLabel: ' demo-app ',
      modelName: ' gemini-pro ',
      kind: 'upsert',
      state: 'running',
      activity: 'test',
      toolName: ' run_command ',
      summary: ' Running vitest ',
      occurredAt: 1765781234567,
    });

    expect(parsed).toEqual({
      version: 1,
      provider: 'antigravity',
      sessionId: 'conv-42',
      agentId: 'sub-7',
      parentAgentId: 'main',
      projectId: 'D:\\Projects\\demo-app',
      projectLabel: 'demo-app',
      modelName: 'gemini-pro',
      kind: 'upsert',
      state: 'running',
      activity: 'test',
      toolName: 'run_command',
      summary: 'Running vitest',
      occurredAt: 1765781234567,
    });
  });

  it('truncates overly long summary strings safely', () => {
    const longSummary = 'a'.repeat(400);
    const parsed = parseAgentEvent({
      version: 1,
      provider: 'codex',
      sessionId: 'sess-1',
      agentId: 'main',
      projectId: 'D:\\repo',
      projectLabel: 'repo',
      kind: 'upsert',
      state: 'coding',
      activity: 'edit',
      summary: longSummary,
      occurredAt: 1000,
    });

    expect(parsed?.summary?.length).toBe(240);
  });

  it('rejects non-object inputs and arrays', () => {
    expect(parseAgentEvent(null)).toBeNull();
    expect(parseAgentEvent(undefined)).toBeNull();
    expect(parseAgentEvent('hello')).toBeNull();
    expect(parseAgentEvent(42)).toBeNull();
    expect(parseAgentEvent([])).toBeNull();
  });

  it('rejects invalid version', () => {
    const base = {
      provider: 'codex',
      sessionId: 'sess-1',
      agentId: 'main',
      projectId: 'D:\\repo',
      projectLabel: 'repo',
      kind: 'upsert',
      occurredAt: 1000,
    };

    expect(parseAgentEvent({ ...base, version: 2 })).toBeNull();
    expect(parseAgentEvent({ ...base, version: '1' })).toBeNull();
    expect(parseAgentEvent(base)).toBeNull();
  });

  it('rejects unknown provider, kind, state, or activity', () => {
    const base = {
      version: 1,
      provider: 'codex',
      sessionId: 'sess-1',
      agentId: 'main',
      projectId: 'D:\\repo',
      projectLabel: 'repo',
      kind: 'upsert',
      occurredAt: 1000,
    };

    expect(parseAgentEvent({ ...base, provider: 'unknown' })).toBeNull();
    expect(parseAgentEvent({ ...base, kind: 'delete' })).toBeNull();
    expect(parseAgentEvent({ ...base, state: 'sleeping' })).toBeNull();
    expect(parseAgentEvent({ ...base, activity: 'gaming' })).toBeNull();
  });

  it('rejects missing or empty required string fields', () => {
    const base = {
      version: 1,
      provider: 'codex',
      sessionId: 'sess-1',
      agentId: 'main',
      projectId: 'D:\\repo',
      projectLabel: 'repo',
      kind: 'upsert',
      occurredAt: 1000,
    };

    expect(parseAgentEvent({ ...base, sessionId: '' })).toBeNull();
    expect(parseAgentEvent({ ...base, agentId: '   ' })).toBeNull();
    expect(parseAgentEvent({ ...base, projectId: undefined })).toBeNull();
    expect(parseAgentEvent({ ...base, projectLabel: 123 })).toBeNull();
  });

  it('rejects non-numeric, NaN, Infinity, or negative occurredAt timestamps', () => {
    const base = {
      version: 1,
      provider: 'codex',
      sessionId: 'sess-1',
      agentId: 'main',
      projectId: 'D:\\repo',
      projectLabel: 'repo',
      kind: 'upsert',
    };

    expect(parseAgentEvent({ ...base, occurredAt: '1000' })).toBeNull();
    expect(parseAgentEvent({ ...base, occurredAt: Number.NaN })).toBeNull();
    expect(
      parseAgentEvent({ ...base, occurredAt: Number.POSITIVE_INFINITY }),
    ).toBeNull();
    expect(parseAgentEvent({ ...base, occurredAt: -5 })).toBeNull();
  });

  it('rejects non-string optional text fields', () => {
    const base = {
      version: 1,
      provider: 'codex',
      sessionId: 'sess-1',
      agentId: 'main',
      projectId: 'D:\\repo',
      projectLabel: 'repo',
      kind: 'upsert',
      occurredAt: 1000,
    };

    expect(parseAgentEvent({ ...base, parentAgentId: 99 })).toBeNull();
    expect(parseAgentEvent({ ...base, modelName: false })).toBeNull();
    expect(parseAgentEvent({ ...base, toolName: {} })).toBeNull();
    expect(parseAgentEvent({ ...base, summary: ['a'] })).toBeNull();
  });
});

describe('protocol helpers', () => {
  it('builds deterministic session keys', () => {
    expect(makeSessionKey('codex', 's1', 'main')).toBe('codex:s1:main');
    expect(makeSessionKey('antigravity', 'c2', 'sub-1')).toBe(
      'antigravity:c2:sub-1',
    );
  });

  it('resolves divisions from state and activity', () => {
    expect(resolveDivision('planning', 'plan')).toBe('planning');
    expect(resolveDivision('thinking', 'plan')).toBe('planning');
    expect(resolveDivision('running', 'test')).toBe('qa');
    expect(resolveDivision('running', 'build')).toBe('qa');
    expect(resolveDivision('success', 'test')).toBe('qa');
    expect(resolveDivision('failure', 'build')).toBe('qa');
    expect(resolveDivision('coding', 'edit')).toBe('dev');
    expect(resolveDivision('running', 'command')).toBe('dev');
    expect(resolveDivision('idle', 'idle')).toBe('dev');
  });
});
