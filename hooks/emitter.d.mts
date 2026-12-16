import type {
  AgentActivity,
  AgentEvent,
  AgentState,
  HookProvider,
} from '../shared/protocol.ts';

export type CommandActivity = 'test' | 'build' | 'commit' | 'install' | 'command';

export interface ToolClassification {
  state: AgentState;
  activity: AgentActivity;
  summary: string;
}

export function classifyCommand(command: unknown): CommandActivity;

export function classifyTool(
  toolName: unknown,
  toolInput?: unknown,
  permissionMode?: unknown,
): ToolClassification;

export function extractStructuredSuccess(
  response: unknown,
  errorField?: unknown,
): boolean | null;

export function normalizeHookPayload(
  payload: unknown,
  provider: HookProvider | string,
  nowMs?: number,
): AgentEvent | null;
