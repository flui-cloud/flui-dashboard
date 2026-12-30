import { Declared, RequestValue } from '../model/agent-cycle.models';

export type AgentStreamEvent =
  | { type: 'delta'; text?: string }
  | { type: 'step'; step?: AgentToolStep }
  | { type: 'done'; result: AgentResult }
  | { type: 'error'; message?: string };

export interface AgentMessage {
  role: 'user' | 'assistant' | 'tool';
  content: string | null;
  tool_calls?: { id: string; type: 'function'; function: { name: string; arguments: string } }[];
  tool_call_id?: string;
  name?: string;
  steps?: AgentToolStep[];
  uiActions?: UiAction[];
  operationPending?: OperationPending[];
  docLinks?: DocLink[];
}

export interface DocLink {
  title: string;
  url: string;
}

export interface AgentToolStep {
  toolCallId: string;
  name: string;
  ok: boolean;
  error?: string;
  result?: unknown;
}

export interface ChatActionRequest extends Declared {
  proposalId: string;
  sentence: string;
  /** What Flui would do, and in its words. An older one leaves both out. */
  action?: string;
  consequence?: string;
  parameters?: RequestValue[];
  estimateNote?: string;
  decideUrl?: string;
  /** Allowing it takes typing this name. */
  nameToType?: string;
}

export interface PendingAction {
  toolCallId: string;
  name: string;
  arguments: Record<string, unknown>;
  tier: 'write' | 'destructive';
  label?: string;
  groupKey?: string;
  /** Arguments the label already tells in words. */
  told?: string[];
  request?: ChatActionRequest;
}

export interface LogSourcesResult {
  apps: string[];
  namespaces: string[];
}

export type UiAction =
  | { kind: 'open_url'; url?: string; label: string }
  | { kind: 'submit_form'; url: string; fields: Record<string, string>; label: string };

export interface OperationPending {
  operationId: string;
  label: string;
  name: string;
}

export interface AgentResult {
  type: 'message' | 'pending_action';
  content?: string;
  pending?: PendingAction[];
  steps: AgentToolStep[];
  messages: AgentMessage[];
  uiActions?: UiAction[];
  operationPending?: OperationPending[];
  docLinks?: DocLink[];
}

export interface Conversation {
  id: string;
  title: string;
  messages: AgentMessage[];
  /** False until its messages were read from Flui. */
  loaded: boolean;
  lastUsedAt?: string;
  waiting?: boolean;
}

export interface Decision {
  approved: string[];
  /** What the person typed, by tool call, where a name was asked for. */
  typedNames?: Record<string, string>;
}

export interface TurnOptions {
  model?: string;
  provider?: string;
  connectionId?: string;
}
