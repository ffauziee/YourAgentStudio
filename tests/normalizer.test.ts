import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  classifyCommand,
  classifyTool,
  extractStructuredSuccess,
  normalizeHookPayload,
} from '../hooks/emitter.mjs';
import { parseAgentEvent } from '../shared/protocol.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const EMITTER_PATH = path.resolve(__dirname, '../hooks/emitter.mjs');
const FIXED_TIME = 1765785000000;

describe('classifyCommand', () => {
  it('classifies test commands', () => {
    expect(classifyCommand('npx vitest run')).toBe('test');
    expect(classifyCommand('npm test')).toBe('test');
    expect(classifyCommand('pnpm run test:unit')).toBe('test');
    expect(classifyCommand('pytest -q tests/')).toBe('test');
    expect(classifyCommand('jest --watchAll=false')).toBe('test');
    expect(classifyCommand('./gradlew test')).toBe('test');
    expect(classifyCommand('cargo test')).toBe('test');
  });

  it('classifies build and typecheck commands', () => {
    expect(classifyCommand('npm run build')).toBe('build');
    expect(classifyCommand('npx tsc --noEmit')).toBe('build');
    expect(classifyCommand('vite build')).toBe('build');
    expect(classifyCommand('cargo build --release')).toBe('build');
    expect(classifyCommand('npm run typecheck')).toBe('build');
  });

  it('classifies commit and install commands', () => {
    expect(classifyCommand('git commit -m "feat: add studio"')).toBe('commit');
    expect(classifyCommand('git commit -m "fix vitest build"')).toBe('commit');
    expect(classifyCommand('git push origin main')).toBe('commit');
    expect(classifyCommand('npm install -D vitest')).toBe('install');
    expect(classifyCommand('pnpm add pixi.js')).toBe('install');
    expect(classifyCommand('pip install pytest')).toBe('install');
    expect(classifyCommand('npm install && npm test')).toBe('test');
  });

  it('falls back to generic command', () => {
    expect(classifyCommand('Get-ChildItem')).toBe('command');
    expect(classifyCommand('git status -s')).toBe('command');
    expect(classifyCommand('')).toBe('command');
    expect(classifyCommand(undefined)).toBe('command');
  });
});

describe('classifyTool', () => {
  it('classifies plan, read, edit, shell, wait, and subagent tools', () => {
    expect(classifyTool('update_plan', {})).toMatchObject({
      state: 'planning',
      activity: 'plan',
    });
    expect(classifyTool('read_file', { Path: 'D:\\repo\\src\\index.ts' })).toEqual({
      state: 'researching',
      activity: 'read',
      summary: 'Reading index.ts',
    });
    expect(classifyTool('edit_file', { file_path: 'D:\\repo\\app.tsx' })).toEqual({
      state: 'coding',
      activity: 'edit',
      summary: 'Editing app.tsx',
    });
    expect(
      classifyTool('run_command', { CommandLine: 'npm test' }),
    ).toMatchObject({
      state: 'running',
      activity: 'test',
    });
    expect(classifyTool('request_user_input', {})).toMatchObject({
      state: 'waiting',
      activity: 'user_input',
    });
    expect(classifyTool('ask_question', {})).toMatchObject({
      state: 'waiting',
      activity: 'user_input',
    });
    expect(
      classifyTool('invoke_subagent', { Role: 'Codebase Researcher' }),
    ).toEqual({
      state: 'thinking',
      activity: 'subagent',
      summary: 'Sub-agent: Codebase Researcher',
    });
  });

  it('handles namespaced tool names', () => {
    expect(classifyTool('default_api:write_file', { Path: 'a.ts' })).toMatchObject(
      {
        state: 'coding',
        activity: 'edit',
        summary: 'Editing a.ts',
      },
    );
  });
});

describe('extractStructuredSuccess', () => {
  it('extracts pass/fail from exit codes, booleans, JSON strings, and error fields', () => {
    expect(extractStructuredSuccess({ exit_code: 0 })).toBe(true);
    expect(extractStructuredSuccess({ exit_code: 1 })).toBe(false);
    expect(extractStructuredSuccess({ exitCode: 0 })).toBe(true);
    expect(extractStructuredSuccess({ exitCode: 2 })).toBe(false);
    expect(extractStructuredSuccess({ ok: true })).toBe(true);
    expect(extractStructuredSuccess({ success: false })).toBe(false);
    expect(extractStructuredSuccess({ is_error: true })).toBe(false);
    expect(extractStructuredSuccess('{"exit_code":0}')).toBe(true);
    expect(extractStructuredSuccess({ exit_code: 0 }, 'Command failed')).toBe(
      false,
    );
    expect(extractStructuredSuccess(undefined, 'Permission denied')).toBe(false);
    expect(extractStructuredSuccess('plain stdout text')).toBeNull();
    expect(extractStructuredSuccess(undefined, undefined)).toBeNull();
  });
});

describe('normalizeHookPayload — Codex lifecycle (snake_case)', () => {
  const baseCodex = {
    session_id: 'codex-sess-1',
    cwd: 'D:\\Projects\\agent-studio\\',
    model: 'gpt-5-codex',
  };

  it('maps SessionStart, UserPromptSubmit (normal & plan), Stop, and SessionEnd', () => {
    const start = normalizeHookPayload(
      { ...baseCodex, hook_event_name: 'SessionStart' },
      'codex',
      FIXED_TIME,
    );
    expect(parseAgentEvent(start)).toEqual({
      version: 1,
      provider: 'codex',
      sessionId: 'codex-sess-1',
      agentId: 'main',
      projectId: 'D:\\Projects\\agent-studio',
      projectLabel: 'agent-studio',
      modelName: 'gpt-5-codex',
      kind: 'upsert',
      state: 'idle',
      activity: 'idle',
      summary: 'Session started',
      occurredAt: FIXED_TIME,
    });

    const promptNormal = normalizeHookPayload(
      {
        ...baseCodex,
        hook_event_name: 'UserPromptSubmit',
        prompt: 'Secret prompt text that must never leak',
      },
      'codex',
      FIXED_TIME,
    );
    expect(promptNormal).toMatchObject({ state: 'thinking', activity: 'think' });
    expect(promptNormal?.summary).not.toContain('Secret prompt');

    const promptPlan = normalizeHookPayload(
      {
        ...baseCodex,
        hook_event_name: 'UserPromptSubmit',
        permission_mode: 'plan',
      },
      'codex',
      FIXED_TIME,
    );
    expect(promptPlan).toMatchObject({ state: 'planning', activity: 'plan' });

    const stop = normalizeHookPayload(
      { ...baseCodex, hook_event_name: 'Stop' },
      'codex',
      FIXED_TIME,
    );
    expect(stop).toMatchObject({ kind: 'upsert', state: 'idle', activity: 'idle' });

    const end = normalizeHookPayload(
      { ...baseCodex, hook_event_name: 'SessionEnd' },
      'codex',
      FIXED_TIME,
    );
    expect(parseAgentEvent(end)).toMatchObject({ kind: 'end' });
  });

  it('maps PreToolUse variants and PermissionRequest', () => {
    const edit = normalizeHookPayload(
      {
        ...baseCodex,
        hook_event_name: 'PreToolUse',
        tool_name: 'apply_patch',
        tool_input: { file_path: 'D:\\Projects\\agent-studio\\server\\index.ts' },
      },
      'codex',
      FIXED_TIME,
    );
    expect(parseAgentEvent(edit)).toMatchObject({
      state: 'coding',
      activity: 'edit',
      toolName: 'apply_patch',
      summary: 'Editing index.ts',
    });

    const read = normalizeHookPayload(
      {
        ...baseCodex,
        hook_event_name: 'PreToolUse',
        tool_name: 'grep',
        tool_input: { pattern: 'parseAgentEvent' },
      },
      'codex',
      FIXED_TIME,
    );
    expect(read).toMatchObject({ state: 'researching', activity: 'read' });

    const testRun = normalizeHookPayload(
      {
        ...baseCodex,
        hook_event_name: 'PreToolUse',
        tool_name: 'shell',
        tool_input: { command: 'npx vitest run' },
      },
      'codex',
      FIXED_TIME,
    );
    expect(testRun).toMatchObject({ state: 'running', activity: 'test' });

    const commitRun = normalizeHookPayload(
      {
        ...baseCodex,
        hook_event_name: 'PreToolUse',
        tool_name: 'shell',
        tool_input: { command: 'git commit -m "chore: init"' },
      },
      'codex',
      FIXED_TIME,
    );
    expect(commitRun).toMatchObject({ state: 'running', activity: 'commit' });

    const userInput = normalizeHookPayload(
      {
        ...baseCodex,
        hook_event_name: 'PreToolUse',
        tool_name: 'request_user_input',
        tool_input: { question: 'Proceed?' },
      },
      'codex',
      FIXED_TIME,
    );
    expect(userInput).toMatchObject({ state: 'waiting', activity: 'user_input' });

    const perm = normalizeHookPayload(
      {
        ...baseCodex,
        hook_event_name: 'PermissionRequest',
        tool_name: 'shell',
      },
      'codex',
      FIXED_TIME,
    );
    expect(parseAgentEvent(perm)).toMatchObject({
      state: 'waiting',
      activity: 'permission',
      toolName: 'shell',
    });
  });

  it('maps PostToolUse for test pass, test fail, and ordinary tools', () => {
    const pass = normalizeHookPayload(
      {
        ...baseCodex,
        hook_event_name: 'PostToolUse',
        tool_name: 'shell',
        tool_input: { command: 'npm test' },
        tool_response: { exit_code: 0 },
      },
      'codex',
      FIXED_TIME,
    );
    expect(parseAgentEvent(pass)).toMatchObject({
      state: 'success',
      activity: 'test',
      summary: 'Tests passed',
    });

    const fail = normalizeHookPayload(
      {
        ...baseCodex,
        hook_event_name: 'PostToolUse',
        tool_name: 'shell',
        tool_input: { command: 'npm test' },
        tool_response: { exit_code: 1 },
      },
      'codex',
      FIXED_TIME,
    );
    expect(parseAgentEvent(fail)).toMatchObject({
      state: 'failure',
      activity: 'test',
      summary: 'Tests failed',
    });

    const normalDone = normalizeHookPayload(
      {
        ...baseCodex,
        hook_event_name: 'PostToolUse',
        tool_name: 'edit_file',
        tool_input: { file_path: 'a.ts' },
        tool_response: { ok: true },
      },
      'codex',
      FIXED_TIME,
    );
    expect(parseAgentEvent(normalDone)).toMatchObject({
      state: 'thinking',
      activity: 'think',
    });
  });

  it('maps SubagentStart and SubagentStop with parentAgentId linkage', () => {
    const start = normalizeHookPayload(
      {
        ...baseCodex,
        hook_event_name: 'SubagentStart',
        agent_id: 'sub-42',
      },
      'codex',
      FIXED_TIME,
    );
    expect(parseAgentEvent(start)).toMatchObject({
      agentId: 'sub-42',
      parentAgentId: 'main',
      kind: 'upsert',
      state: 'thinking',
      activity: 'subagent',
    });

    const stop = normalizeHookPayload(
      {
        ...baseCodex,
        hook_event_name: 'SubagentStop',
        agent_id: 'sub-42',
      },
      'codex',
      FIXED_TIME,
    );
    expect(parseAgentEvent(stop)).toMatchObject({
      agentId: 'sub-42',
      parentAgentId: 'main',
      kind: 'end',
      activity: 'subagent',
    });
  });
});

describe('normalizeHookPayload — Antigravity lifecycle (camelCase)', () => {
  const baseAgy = {
    conversationId: 'agy-conv-99',
    workspacePaths: ['D:\\Projects\\agent-studio'],
    modelName: 'gemini-3-pro',
  };

  it('maps SessionStart, PreInvocation, PostInvocation, and Stop', () => {
    const start = normalizeHookPayload(
      { ...baseAgy, hookEventName: 'SessionStart' },
      'antigravity',
      FIXED_TIME,
    );
    expect(parseAgentEvent(start)).toEqual({
      version: 1,
      provider: 'antigravity',
      sessionId: 'agy-conv-99',
      agentId: 'main',
      projectId: 'D:\\Projects\\agent-studio',
      projectLabel: 'agent-studio',
      modelName: 'gemini-3-pro',
      kind: 'upsert',
      state: 'idle',
      activity: 'idle',
      summary: 'Session started',
      occurredAt: FIXED_TIME,
    });

    const preInv = normalizeHookPayload(
      { ...baseAgy, hookEventName: 'PreInvocation' },
      'antigravity',
      FIXED_TIME,
    );
    expect(preInv).toMatchObject({ state: 'thinking', activity: 'think' });

    const postInv = normalizeHookPayload(
      { ...baseAgy, hookEventName: 'PostInvocation' },
      'antigravity',
      FIXED_TIME,
    );
    expect(postInv).toMatchObject({ state: 'thinking', activity: 'think' });

    const stop = normalizeHookPayload(
      { ...baseAgy, hookEventName: 'Stop' },
      'antigravity',
      FIXED_TIME,
    );
    expect(stop).toMatchObject({ state: 'idle', activity: 'idle' });
  });

  it('maps PreToolUse and PostToolUse (with & without error) and invoke_subagent', () => {
    const preTest = normalizeHookPayload(
      {
        ...baseAgy,
        hookEventName: 'PreToolUse',
        toolCall: {
          id: 'tc-1',
          name: 'run_command',
          args: { CommandLine: 'npm test' },
        },
      },
      'antigravity',
      FIXED_TIME,
    );
    expect(parseAgentEvent(preTest)).toMatchObject({
      state: 'running',
      activity: 'test',
      toolName: 'run_command',
      summary: 'Running npm test',
    });

    const postPass = normalizeHookPayload(
      {
        ...baseAgy,
        hookEventName: 'PostToolUse',
        toolCall: {
          id: 'tc-1',
          name: 'run_command',
          args: { CommandLine: 'npm test' },
        },
      },
      'antigravity',
      FIXED_TIME,
    );
    expect(parseAgentEvent(postPass)).toMatchObject({
      state: 'success',
      activity: 'test',
      summary: 'Tests passed',
    });

    const postFail = normalizeHookPayload(
      {
        ...baseAgy,
        hookEventName: 'PostToolUse',
        toolCall: {
          id: 'tc-1',
          name: 'run_command',
          args: { CommandLine: 'npm test' },
        },
        error: 'Command exited with code 1',
      },
      'antigravity',
      FIXED_TIME,
    );
    expect(parseAgentEvent(postFail)).toMatchObject({
      state: 'failure',
      activity: 'test',
      summary: 'Tests failed',
    });

    const subagent = normalizeHookPayload(
      {
        ...baseAgy,
        hookEventName: 'PreToolUse',
        toolCall: {
          id: 'tc-2',
          name: 'invoke_subagent',
          args: { Role: 'Code Reviewer' },
        },
      },
      'antigravity',
      FIXED_TIME,
    );
    expect(parseAgentEvent(subagent)).toMatchObject({
      state: 'thinking',
      activity: 'subagent',
      toolName: 'invoke_subagent',
    });
  });
});

describe('normalizeHookPayload — malformed inputs', () => {
  it('returns null safely for invalid payloads, providers, or missing required fields', () => {
    expect(normalizeHookPayload(null, 'codex')).toBeNull();
    expect(normalizeHookPayload('bad', 'codex')).toBeNull();
    expect(normalizeHookPayload([], 'antigravity')).toBeNull();
    expect(normalizeHookPayload({}, 'codex')).toBeNull();
    expect(
      normalizeHookPayload({ hook_event_name: 'SessionStart' }, 'codex'),
    ).toBeNull();
    expect(
      normalizeHookPayload({ session_id: 's1' }, 'codex'),
    ).toBeNull();
    expect(
      normalizeHookPayload(
        { hook_event_name: 'UnknownEvent', session_id: 's1' },
        'codex',
      ),
    ).toBeNull();
    expect(
      normalizeHookPayload(
        { hookEventName: 'SessionStart', conversationId: 'c1' },
        'unknown-provider',
      ),
    ).toBeNull();
  });
});

describe('emitter.mjs CLI fail-open smoke test', () => {
  it('prints {} and exits 0 for antigravity when target port is unreachable', () => {
    const samplePayload = JSON.stringify({
      hookEventName: 'SessionStart',
      conversationId: 'smoke-conv-1',
      workspacePaths: ['D:\\Projects\\agent-studio'],
    });

    const result = spawnSync(
      process.execPath,
      [EMITTER_PATH, '--provider', 'antigravity', '--port', '43999'],
      {
        input: samplePayload,
        encoding: 'utf8',
        timeout: 3000,
      },
    );

    expect(result.status).toBe(0);
    expect(result.stdout.trim()).toBe('{}');
  });

  it('prints {} and exits 0 for antigravity even on malformed stdin JSON', () => {
    const result = spawnSync(
      process.execPath,
      [EMITTER_PATH, '--provider', 'antigravity', '--port', '43999'],
      {
        input: '{not valid json',
        encoding: 'utf8',
        timeout: 3000,
      },
    );

    expect(result.status).toBe(0);
    expect(result.stdout.trim()).toBe('{}');
  });
});
