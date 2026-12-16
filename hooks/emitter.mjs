#!/usr/bin/env node
import http from 'node:http';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const MAX_STDIN_BYTES = 2 * 1024 * 1024; // 2 MB safety cap
const DEFAULT_HOST = '127.0.0.1';
const DEFAULT_PORT = 43110;
const DEFAULT_TIMEOUT_MS = 300;

const TEST_CMD_PATTERNS = [
  /\b(vitest|jest|pytest|mocha|ava|tap|phpunit|rspec|unittest|ctest)\b/i,
  /\b(npm|pnpm|yarn|bun)\s+(run\s+)?(test|test:[a-z0-9_-]+)\b/i,
  /\b(npm|pnpm|yarn|bun)\s+t\b/i,
  /\b(go|cargo|dotnet|flutter|swift)\s+test\b/i,
  /\b(mvn|mvnw|gradle|gradlew|\.?[\\/]?gradlew(\.bat)?)\s+([a-z0-9:_-]*test)\b/i,
  /\b(playwright|cypress)\s+(test|run)\b/i,
  /\bpython(\d+(\.\d+)?)?\s+-m\s+(pytest|unittest)\b/i,
];

const BUILD_CMD_PATTERNS = [
  /\b(tsc|webpack|esbuild|rollup|tsup|parcel|rustc|clang|gcc)\b/i,
  /\b(vite|next|nuxt|astro|svelte-kit|remix|turbo)\s+build\b/i,
  /\b(npm|pnpm|yarn|bun)\s+(run\s+)?(build|build:[a-z0-9_-]+|typecheck|compile)\b/i,
  /\b(cargo|go|dotnet|flutter|swift)\s+(build|check)\b/i,
  /\b(mvn|mvnw|gradle|gradlew|\.?[\\/]?gradlew(\.bat)?)\s+(build|compile|package|assemble)\b/i,
  /\bcmake\s+--build\b/i,
];

const COMMIT_CMD_PATTERNS = [
  /^\s*git\s+(commit|push|tag|merge|rebase|cherry-pick)\b/i,
  /^\s*gh\s+pr\s+(create|merge)\b/i,
];

const INSTALL_CMD_PATTERNS = [
  /^\s*(npm|pnpm|yarn|bun)\s+(install|i|ci|add|update|upgrade)\b/i,
  /^\s*(pip|pip3|uv\s+pip)\s+install\b/i,
  /^\s*uv\s+(sync|add)\b/i,
  /^\s*(cargo|composer|bundle)\s+(add|install)\b/i,
  /^\s*go\s+(get|mod\s+tidy)\b/i,
  /^\s*(winget|choco|scoop)\s+install\b/i,
];

const WAIT_INPUT_TOOLS = new Set([
  'ask_question',
  'request_user_input',
  'ask_user',
  'askuserquestion',
  'prompt_user',
]);

const PERMISSION_TOOLS = new Set([
  'ask_custom_permission',
  'request_permission',
]);

const PLAN_TOOLS = new Set([
  'update_plan',
  'enterplanmode',
  'exitplanmode',
  'plan',
  'create_plan',
  'write_plan',
  'update_steps',
  'todowrite',
  'todo_write',
]);

const SUBAGENT_TOOLS = new Set([
  'invoke_subagent',
  'spawn_agent',
  'subagent',
  'task',
  'agent',
]);

const EDIT_TOOLS = new Set([
  'edit_file',
  'write_file',
  'apply_patch',
  'replace_file_content',
  'multi_replace_file_content',
  'write_to_file',
  'create_file',
  'delete_file',
  'notebook_edit',
  'notebookedit',
  'str_replace',
  'str_replace_editor',
  'patch_file',
  'edit',
  'write',
]);

const READ_TOOLS = new Set([
  'read_file',
  'view_file',
  'view_file_outline',
  'view_code_item',
  'grep',
  'grep_search',
  'ripgrep',
  'glob',
  'find_by_name',
  'find_files',
  'list_dir',
  'list_files',
  'ls',
  'search_web',
  'websearch',
  'web_search',
  'webfetch',
  'web_fetch',
  'read_url_content',
  'read_resource',
  'list_resources',
  'search_files',
  'read',
]);

const SHELL_TOOLS = new Set([
  'run_command',
  'run_shell_command',
  'bash',
  'shell',
  'exec_command',
  'execute_command',
  'terminal',
  'powershell',
  'cmd',
  'exec',
]);

function isRecord(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readString(value) {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function normalizeToolKey(toolName) {
  const raw = readString(toolName);
  if (!raw) {
    return '';
  }
  // Handle namespaced tool names like default_api:edit_file or mcp__server__tool
  const colonIdx = raw.lastIndexOf(':');
  const base = colonIdx >= 0 ? raw.slice(colonIdx + 1) : raw;
  return base.toLowerCase();
}

function extractCommandString(toolInput) {
  if (typeof toolInput === 'string') {
    return readString(toolInput);
  }
  if (!isRecord(toolInput)) {
    return null;
  }
  const candidates = [
    toolInput.CommandLine,
    toolInput.command,
    toolInput.cmd,
    toolInput.script,
    toolInput.command_line,
  ];
  for (const candidate of candidates) {
    const str = readString(candidate);
    if (str) {
      return str;
    }
  }
  return null;
}

function extractFileBasename(toolInput) {
  if (!isRecord(toolInput)) {
    return null;
  }
  const candidates = [
    toolInput.Path,
    toolInput.path,
    toolInput.file_path,
    toolInput.filePath,
    toolInput.TargetFile,
    toolInput.target_file,
    toolInput.filename,
  ];
  for (const candidate of candidates) {
    const str = readString(candidate);
    if (str) {
      const normalized = str.replace(/[\\/]+$/, '');
      const base = path.win32.basename(normalized);
      if (base) {
        return base;
      }
    }
  }
  return null;
}

function sanitizeCommandSummary(command, activity) {
  const fallbackByActivity = {
    test: 'Running tests',
    build: 'Running build',
    commit: 'Running git commit',
    install: 'Installing packages',
    command: 'Running command',
  };
  if (!command) {
    return fallbackByActivity[activity] ?? 'Running command';
  }
  // Take only the first line and first 1-3 simple tokens without leaking secrets/env values
  const firstLine = command.split(/[\r\n]+/)[0]?.trim() ?? '';
  const tokens = firstLine
    .split(/\s+/)
    .filter((token) => token.length > 0 && !token.includes('='))
    .slice(0, 3);

  if (tokens.length === 0) {
    return fallbackByActivity[activity] ?? 'Running command';
  }

  const snippet = tokens.join(' ').slice(0, 48);
  return `Running ${snippet}`;
}

function classifyCommandSegment(segment) {
  for (const pattern of COMMIT_CMD_PATTERNS) {
    if (pattern.test(segment)) {
      return 'commit';
    }
  }
  for (const pattern of INSTALL_CMD_PATTERNS) {
    if (pattern.test(segment)) {
      return 'install';
    }
  }
  for (const pattern of TEST_CMD_PATTERNS) {
    if (pattern.test(segment)) {
      return 'test';
    }
  }
  for (const pattern of BUILD_CMD_PATTERNS) {
    if (pattern.test(segment)) {
      return 'build';
    }
  }
  return 'command';
}

const COMMAND_PRIORITY = {
  test: 4,
  build: 3,
  commit: 2,
  install: 1,
  command: 0,
};

/**
 * Classifies a shell command string into a canonical activity category.
 * @param {unknown} command
 * @returns {'test' | 'build' | 'commit' | 'install' | 'command'}
 */
export function classifyCommand(command) {
  const cmd = readString(command);
  if (!cmd) {
    return 'command';
  }

  const segments = cmd
    .split(/(?:&&|\|\||;|\r?\n)+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  let best = 'command';
  for (const segment of segments) {
    const category = classifyCommandSegment(segment);
    if (COMMAND_PRIORITY[category] > COMMAND_PRIORITY[best]) {
      best = category;
    }
  }
  return best;
}

/**
 * Classifies a tool invocation into canonical AgentState, AgentActivity, and safe summary.
 * @param {unknown} toolName
 * @param {unknown} toolInput
 * @param {unknown} [permissionMode]
 * @returns {{ state: string, activity: string, summary: string }}
 */
export function classifyTool(toolName, toolInput, permissionMode) {
  const key = normalizeToolKey(toolName);
  const shortName = readString(toolName) ?? 'tool';

  if (WAIT_INPUT_TOOLS.has(key)) {
    return {
      state: 'waiting',
      activity: 'user_input',
      summary: 'Waiting for user input',
    };
  }

  if (PERMISSION_TOOLS.has(key)) {
    return {
      state: 'waiting',
      activity: 'permission',
      summary: 'Awaiting permission',
    };
  }

  if (PLAN_TOOLS.has(key) || (key.includes('plan') && !EDIT_TOOLS.has(key))) {
    return {
      state: 'planning',
      activity: 'plan',
      summary: 'Updating plan',
    };
  }

  if (SUBAGENT_TOOLS.has(key)) {
    const role = isRecord(toolInput) ? readString(toolInput.Role ?? toolInput.role) : null;
    return {
      state: 'thinking',
      activity: 'subagent',
      summary: role ? `Sub-agent: ${role.slice(0, 40)}` : 'Running sub-agent',
    };
  }

  if (SHELL_TOOLS.has(key)) {
    const command = extractCommandString(toolInput);
    const activity = classifyCommand(command);
    return {
      state: 'running',
      activity,
      summary: sanitizeCommandSummary(command, activity),
    };
  }

  if (EDIT_TOOLS.has(key)) {
    const file = extractFileBasename(toolInput);
    return {
      state: 'coding',
      activity: 'edit',
      summary: file ? `Editing ${file}` : 'Editing code',
    };
  }

  if (READ_TOOLS.has(key)) {
    const file = extractFileBasename(toolInput);
    return {
      state: 'researching',
      activity: 'read',
      summary: file ? `Reading ${file}` : `Researching (${shortName})`,
    };
  }

  if (readString(permissionMode)?.toLowerCase() === 'plan') {
    return {
      state: 'planning',
      activity: 'plan',
      summary: `Planning (${shortName})`,
    };
  }

  return {
    state: 'running',
    activity: 'tool',
    summary: `Using ${shortName}`,
  };
}

/**
 * Extracts structured pass/fail boolean from tool response or error field.
 * Returns true for pass, false for fail, or null if indeterminate.
 * @param {unknown} response
 * @param {unknown} [errorField]
 * @returns {boolean | null}
 */
export function extractStructuredSuccess(response, errorField) {
  if (errorField !== undefined && errorField !== null && errorField !== false && errorField !== '') {
    return false;
  }

  let target = response;
  if (typeof target === 'boolean') {
    return target;
  }

  if (typeof target === 'string') {
    const trimmed = target.trim();
    if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
      try {
        target = JSON.parse(trimmed);
      } catch {
        return null;
      }
    } else {
      return null;
    }
  }

  if (!isRecord(target)) {
    return null;
  }

  if (
    target.error !== undefined &&
    target.error !== null &&
    target.error !== false &&
    target.error !== ''
  ) {
    return false;
  }

  if (target.is_error === true || target.isError === true) {
    return false;
  }
  if (target.ok === false || target.success === false || target.passed === false) {
    return false;
  }

  const numericCodes = [
    target.exit_code,
    target.exitCode,
    target.code,
    target.status,
  ];
  for (const code of numericCodes) {
    if (typeof code === 'number' && Number.isFinite(code)) {
      return code === 0;
    }
  }

  if (
    target.ok === true ||
    target.success === true ||
    target.passed === true ||
    target.is_error === false ||
    target.isError === false
  ) {
    return true;
  }

  return null;
}

function normalizeProject(rawPath) {
  const str = readString(rawPath);
  if (!str) {
    return {
      projectId: 'unknown-workspace',
      projectLabel: 'workspace',
    };
  }

  // Strip trailing slashes except drive root like C:\ or /
  let normalized = str;
  if (!/^[a-zA-Z]:[\\/]?$/.test(normalized) && normalized !== '/') {
    normalized = normalized.replace(/[\\/]+$/, '');
  }

  const label = path.win32.basename(normalized) || normalized;
  return {
    projectId: normalized,
    projectLabel: label,
  };
}

function extractProjectPath(payload, provider) {
  if (provider === 'antigravity') {
    if (Array.isArray(payload.workspacePaths)) {
      for (const item of payload.workspacePaths) {
        const str = readString(item);
        if (str) {
          return str;
        }
      }
    }
    return (
      readString(payload.cwd) ??
      readString(payload.workspacePath) ??
      readString(payload.projectPath)
    );
  }

  return (
    readString(payload.cwd) ??
    readString(payload.workspace_path) ??
    readString(payload.project_dir)
  );
}

/**
 * Normalizes a raw Codex Desktop or Antigravity Desktop hook payload into a canonical AgentEvent.
 * Returns null if the payload is malformed or unsupported.
 * @param {unknown} payload
 * @param {'codex' | 'antigravity'} provider
 * @param {number} [nowMs]
 * @returns {object | null}
 */
export function normalizeHookPayload(payload, provider, nowMs = Date.now()) {
  if (!isRecord(payload)) {
    return null;
  }
  if (provider !== 'codex' && provider !== 'antigravity') {
    return null;
  }

  const timestamp =
    typeof nowMs === 'number' && Number.isFinite(nowMs) && nowMs >= 0
      ? nowMs
      : Date.now();

  const eventName =
    provider === 'codex'
      ? readString(payload.hook_event_name)
      : readString(payload.hookEventName ?? payload.hook_event_name);

  const sessionId =
    provider === 'codex'
      ? readString(payload.session_id)
      : readString(payload.conversationId ?? payload.sessionId);

  if (!eventName || !sessionId) {
    return null;
  }

  const { projectId, projectLabel } = normalizeProject(
    extractProjectPath(payload, provider),
  );

  const modelName =
    provider === 'codex'
      ? readString(payload.model ?? payload.model_name)
      : readString(payload.modelName ?? payload.model);

  const permissionMode =
    provider === 'codex'
      ? readString(payload.permission_mode)
      : readString(payload.permissionMode ?? payload.mode);

  const rawAgentId =
    provider === 'codex'
      ? readString(payload.agent_id ?? payload.subagent_id)
      : readString(payload.agentId ?? payload.subagentId);

  const rawParentAgentId =
    provider === 'codex'
      ? readString(payload.parent_agent_id)
      : readString(payload.parentAgentId);

  const base = {
    version: 1,
    provider,
    sessionId,
    agentId: rawAgentId ?? 'main',
    projectId,
    projectLabel,
    occurredAt: timestamp,
  };

  if (rawParentAgentId) {
    base.parentAgentId = rawParentAgentId;
  }
  if (modelName) {
    base.modelName = modelName;
  }

  switch (eventName) {
    case 'SessionStart':
      return {
        ...base,
        kind: 'upsert',
        state: 'idle',
        activity: 'idle',
        summary: 'Session started',
      };

    case 'SessionEnd':
      return {
        ...base,
        kind: 'end',
        summary: 'Session ended',
      };

    case 'UserPromptSubmit':
    case 'PreInvocation': {
      const isPlan = permissionMode?.toLowerCase() === 'plan';
      return {
        ...base,
        kind: 'upsert',
        state: isPlan ? 'planning' : 'thinking',
        activity: isPlan ? 'plan' : 'think',
        summary: isPlan ? 'Planning task' : 'Thinking',
      };
    }

    case 'PostInvocation':
      return {
        ...base,
        kind: 'upsert',
        state: 'thinking',
        activity: 'think',
        summary: 'Processing response',
      };

    case 'PermissionRequest': {
      const toolName =
        provider === 'codex'
          ? readString(payload.tool_name)
          : readString(payload.toolCall?.name ?? payload.toolName);
      const evt = {
        ...base,
        kind: 'upsert',
        state: 'waiting',
        activity: 'permission',
        summary: toolName ? `Permission needed: ${toolName}` : 'Permission needed',
      };
      if (toolName) {
        evt.toolName = toolName;
      }
      return evt;
    }

    case 'PreToolUse': {
      const toolCall = isRecord(payload.toolCall) ? payload.toolCall : null;
      const toolName =
        provider === 'codex'
          ? readString(payload.tool_name)
          : readString(toolCall?.name ?? payload.toolName);
      const toolInput =
        provider === 'codex'
          ? payload.tool_input
          : (toolCall?.args ?? payload.toolInput);

      const classified = classifyTool(toolName, toolInput, permissionMode);
      const evt = {
        ...base,
        kind: 'upsert',
        state: classified.state,
        activity: classified.activity,
        summary: classified.summary,
      };
      if (toolName) {
        evt.toolName = toolName;
      }
      return evt;
    }

    case 'PostToolUse': {
      const toolCall = isRecord(payload.toolCall) ? payload.toolCall : null;
      const toolName =
        provider === 'codex'
          ? readString(payload.tool_name)
          : readString(toolCall?.name ?? payload.toolName);
      const toolInput =
        provider === 'codex'
          ? payload.tool_input
          : (toolCall?.args ?? payload.toolInput);
      const toolResponse =
        provider === 'codex'
          ? payload.tool_response
          : (payload.toolResponse ?? payload.response ?? payload.result);
      const errorField = payload.error;

      const classified = classifyTool(toolName, toolInput, permissionMode);
      const structured = extractStructuredSuccess(toolResponse, errorField);
      const isQaActivity =
        classified.activity === 'test' || classified.activity === 'build';

      let state = 'thinking';
      let activity = 'think';
      let summary = 'Reviewing tool output';

      if (isQaActivity) {
        if (structured === false) {
          state = 'failure';
          activity = classified.activity;
          summary = classified.activity === 'test' ? 'Tests failed' : 'Build failed';
        } else if (structured === true || (structured === null && provider === 'antigravity')) {
          state = 'success';
          activity = classified.activity;
          summary =
            classified.activity === 'test' ? 'Tests passed' : 'Build succeeded';
        }
      } else if (structured === false) {
        state = 'failure';
        activity = classified.activity;
        summary = toolName ? `${toolName} failed` : 'Tool failed';
      }

      const evt = {
        ...base,
        kind: 'upsert',
        state,
        activity,
        summary,
      };
      if (toolName) {
        evt.toolName = toolName;
      }
      return evt;
    }

    case 'Stop':
      return {
        ...base,
        kind: 'upsert',
        state: 'idle',
        activity: 'idle',
        summary: 'Ready',
      };

    case 'SubagentStart': {
      const subId = rawAgentId ?? 'subagent';
      return {
        ...base,
        agentId: subId,
        parentAgentId: rawParentAgentId ?? 'main',
        kind: 'upsert',
        state: 'thinking',
        activity: 'subagent',
        summary: 'Sub-agent started',
      };
    }

    case 'SubagentStop': {
      const subId = rawAgentId ?? 'subagent';
      return {
        ...base,
        agentId: subId,
        parentAgentId: rawParentAgentId ?? 'main',
        kind: 'end',
        activity: 'subagent',
        summary: 'Sub-agent finished',
      };
    }

    default:
      return null;
  }
}

function parseCliArgs(argv) {
  const args = {
    provider: '',
    host: DEFAULT_HOST,
    port: DEFAULT_PORT,
    timeoutMs: DEFAULT_TIMEOUT_MS,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i];
    const next = argv[i + 1];
    if (flag === '--provider' && next) {
      args.provider = next;
      i += 1;
    } else if (flag === '--host' && next) {
      args.host = next;
      i += 1;
    } else if (flag === '--port' && next) {
      const parsed = Number.parseInt(next, 10);
      if (Number.isFinite(parsed) && parsed > 0 && parsed <= 65535) {
        args.port = parsed;
      }
      i += 1;
    } else if (flag === '--timeout' && next) {
      const parsed = Number.parseInt(next, 10);
      if (Number.isFinite(parsed) && parsed > 0) {
        args.timeoutMs = parsed;
      }
      i += 1;
    }
  }
  return args;
}

function readStdinText() {
  return new Promise((resolve) => {
    const chunks = [];
    let totalBytes = 0;
    let settled = false;

    const finish = () => {
      if (settled) {
        return;
      }
      settled = true;
      resolve(Buffer.concat(chunks).toString('utf8'));
    };

    process.stdin.on('data', (chunk) => {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      if (totalBytes + buf.length <= MAX_STDIN_BYTES) {
        chunks.push(buf);
        totalBytes += buf.length;
      }
    });
    process.stdin.on('end', finish);
    process.stdin.on('error', finish);
  });
}

function postJsonFailOpen(host, port, payloadObj, timeoutMs) {
  return new Promise((resolve) => {
    let settled = false;
    const done = () => {
      if (!settled) {
        settled = true;
        resolve();
      }
    };

    try {
      const body = JSON.stringify(payloadObj);
      const req = http.request(
        {
          hostname: host,
          port,
          path: '/api/events',
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Content-Length': Buffer.byteLength(body),
          },
          timeout: timeoutMs,
        },
        (res) => {
          res.resume();
          res.on('end', done);
          res.on('error', done);
        },
      );

      req.on('timeout', () => {
        req.destroy();
        done();
      });
      req.on('error', done);

      req.write(body);
      req.end();
    } catch {
      done();
    }
  });
}

async function runCli() {
  const { provider, host, port, timeoutMs } = parseCliArgs(process.argv.slice(2));

  try {
    const rawText = await readStdinText();
    const trimmed = rawText.trim();
    if (trimmed.length > 0 && (provider === 'codex' || provider === 'antigravity')) {
      const parsed = JSON.parse(trimmed);
      const event = normalizeHookPayload(parsed, provider);
      if (event) {
        await postJsonFailOpen(host, port, event, timeoutMs);
      }
    }
  } catch {
    // Fail-open: never block or crash Codex Desktop or Antigravity Desktop hooks
  } finally {
    if (provider === 'antigravity') {
      try {
        process.stdout.write('{}\n');
      } catch {
        // Ignore stdout write errors
      }
    }
    process.exitCode = 0;
  }
}

function isMainModule() {
  if (!process.argv[1]) {
    return false;
  }
  try {
    const entryUrl = pathToFileURL(path.resolve(process.argv[1])).href;
    return import.meta.url.toLowerCase() === entryUrl.toLowerCase();
  } catch {
    return false;
  }
}

if (isMainModule()) {
  void runCli();
}
