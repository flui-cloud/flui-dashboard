export type ActionBinding = Record<string, string>;

export const PROPOSAL_STATUS = {
  PENDING: 'PENDING',
  APPROVED: 'APPROVED',
  CONSUMED: 'CONSUMED',
  DENIED: 'DENIED',
} as const;

export type ProposalStatus = (typeof PROPOSAL_STATUS)[keyof typeof PROPOSAL_STATUS];

export const PROPOSAL_DECISION = {
  ONCE: 'once',
  ALWAYS: 'always',
  DENY: 'deny',
} as const;

export type ProposalDecision = (typeof PROPOSAL_DECISION)[keyof typeof PROPOSAL_DECISION];

export const COMMAND_STATUS = {
  AUTHORIZED: 'AUTHORIZED',
  RUNNING: 'RUNNING',
  OBSERVING: 'OBSERVING',
  SUCCEEDED: 'SUCCEEDED',
  FAILED: 'FAILED',
  BLOCKED: 'BLOCKED',
  UNCERTAIN: 'UNCERTAIN',
} as const;

export type CommandStatus = (typeof COMMAND_STATUS)[keyof typeof COMMAND_STATUS];

/** What Flui did after a yes. */
export interface AgentCommand {
  id: string;
  status: CommandStatus;
  finished: boolean;
  message?: string;
  operationId?: string;
  startedAt?: string;
  finishedAt?: string;
}

export interface RequestTarget {
  type: string;
  id: string;
  name?: string;
  clusterName?: string;
  projectName?: string;
}

/** A person's answer to one request. */
export interface RequestAnswer {
  id: string;
  decision: ProposalDecision;
  confirmName?: string;
}

/** What Flui itself reads in a request. Never worked out here from its values, which are of who asks. */
export interface DeclaredRisk {
  readonly code: string;
  readonly message: string;
  readonly level: 'risk' | 'note';
}

export interface RequestValue {
  readonly name: string;
  readonly value: string;
  readonly in?: 'query' | 'body';
  /** Set by Flui on what was chosen for one component: a name alone can be anything somebody sent. */
  readonly choice?: boolean;
}

/** Where a copy or an instance goes. */
export interface RequestDestination {
  readonly project?: string;
  readonly cluster?: string;
  /** Null when the original is gone. */
  readonly sameAsOriginal?: boolean | null;
}

/** Said of a request wherever it is answered. An older Flui leaves all of it out. */
export interface Declared {
  risks?: readonly DeclaredRisk[] | null;
  destination?: RequestDestination | null;
  /** What its sentence ends with: with what it is asked. */
  clause?: string;
}

export interface AgentProposal extends Declared {
  id: string;
  keyId?: string | null;
  action: string;
  routePath?: string | null;
  binding?: ActionBinding | null;
  sentence: string;
  offersAlways: boolean;
  /** True for removals, key widening and real data: answered one call at a time, never "always". */
  asksEveryTime?: boolean;
  consequence?: string | null;
  estimateRef?: string | null;
  estimate?: Record<string, unknown> | null;
  status: ProposalStatus;
  expiresAt?: string | null;
  decidedAt?: string | null;
  decidedByUserId?: string | null;
  concessionId?: string | null;
  createdAt: string;
  updatedAt?: string;
  parameters?: RequestValue[];
  target?: RequestTarget;
  requester?: { keyId?: string; keyName?: string };
  /** Allowing it takes typing `nameToType`. */
  confirmByName?: boolean;
  nameToType?: string;
  command?: AgentCommand;
}

export interface SentenceParts {
  /** What is asked. */
  readonly what: string;
  /** With what: which data, which backup, where. Always shown whole. */
  readonly how: string | null;
}

/** Flui joins what is asked and with what by a dash. */
const JOINT = ' — ';

export const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/** A request in two parts, whatever it is about. A name can hold the same dash: only Flui knows where it ends. */
export function sentenceParts({
  sentence,
  clause,
}: Pick<AgentProposal, 'sentence' | 'clause'>): SentenceParts {
  const said = sentence.trim();
  const tail = clause?.trim();
  if (!tail || !said.endsWith(JOINT + tail)) return { what: capital(said), how: null };
  return { what: capital(said.slice(0, -(JOINT + tail).length)), how: capital(tail) };
}

export interface AgentConcession {
  id: string;
  keyId?: string | null;
  action: string;
  binding?: ActionBinding | null;
  sentence: string;
  fromProposalId?: string | null;
  createdAt: string;
  lastUsedAt?: string | null;
  revokedAt?: string | null;
  revokedByUserId?: string | null;
}

export interface ConcessionOperation {
  id: string;
  operationType: string;
  status: string;
  progress?: number | null;
  resourceName?: string | null;
  startedAt?: string | null;
}

export interface DecideResult {
  proposal: AgentProposal;
  concession: AgentConcession | null;
}

export interface RevokeResult {
  concession: AgentConcession;
  stopRequested: string[];
  stillRunning: string[];
}

export function isProposalLive(
  proposal: Pick<AgentProposal, 'status' | 'expiresAt'>,
  now: number = Date.now(),
): boolean {
  if (proposal.status !== PROPOSAL_STATUS.PENDING) return false;
  if (!proposal.expiresAt) return true;
  const at = Date.parse(proposal.expiresAt);
  return Number.isNaN(at) ? false : at > now;
}

export interface RequestOutcome {
  tone: 'success' | 'warning' | 'error' | 'neutral' | 'progress';
  label: string;
  detail?: string;
}

const OUTCOMES: Record<CommandStatus, RequestOutcome> = {
  AUTHORIZED: { tone: 'progress', label: 'Allowed, about to start' },
  RUNNING: { tone: 'progress', label: 'Being carried out' },
  OBSERVING: { tone: 'progress', label: 'Checking the result' },
  SUCCEEDED: { tone: 'success', label: 'Done' },
  FAILED: { tone: 'error', label: 'Did not succeed' },
  BLOCKED: { tone: 'warning', label: 'Not started' },
  UNCERTAIN: { tone: 'warning', label: 'Needs checking' },
};

export function outcomeOf(proposal: AgentProposal, now: number = Date.now()): RequestOutcome {
  const { status, command } = proposal;
  if (status === PROPOSAL_STATUS.DENIED) return { tone: 'neutral', label: 'Denied' };
  if (command) return { ...OUTCOMES[command.status], detail: command.message };
  if (status !== PROPOSAL_STATUS.PENDING) return { tone: 'neutral', label: 'Allowed' };
  return isProposalLive(proposal, now)
    ? { tone: 'progress', label: 'Waiting for an answer' }
    : { tone: 'neutral', label: 'Expired without an answer' };
}

/** Flui is still on it, so its state is worth reading again. */
export function isUnderWay({ command }: AgentProposal): boolean {
  return !!command && !command.finished && command.status !== COMMAND_STATUS.UNCERTAIN;
}

const RECENT_MS = 24 * 60 * 60_000;
const RECENT_MAX = 10;

/** The last answers, and before them whatever still needs somebody to look. */
export function recentlyAnswered(
  proposals: readonly AgentProposal[],
  now: number = Date.now(),
): AgentProposal[] {
  const open = (p: AgentProposal) => !!p.command && !p.command.finished;
  const at = (p: AgentProposal) => Date.parse(p.decidedAt ?? p.createdAt);
  return proposals
    .filter((p) => p.decidedAt && (open(p) || now - at(p) < RECENT_MS))
    .sort((a, b) => Number(open(b)) - Number(open(a)) || at(b) - at(a))
    .slice(0, RECENT_MAX);
}

/** The resource, and where it lives, as a person names them. */
export function subjectOf({ target }: AgentProposal): string {
  if (!target) return '';
  return [target.name ?? target.id, target.projectName, target.clusterName]
    .filter(Boolean)
    .join(' · ');
}

export function offersAlways(proposal: Pick<AgentProposal, 'offersAlways'>): boolean {
  return proposal.offersAlways === true;
}

export function waitingOn(
  proposals: readonly AgentProposal[],
  now: number = Date.now(),
): AgentProposal[] {
  return proposals.filter((p) => isProposalLive(p, now));
}

export function expiredCount(
  proposals: readonly AgentProposal[],
  now: number = Date.now(),
): number {
  return proposals.filter((p) => p.status === PROPOSAL_STATUS.PENDING && !isProposalLive(p, now))
    .length;
}

export function standingConcessions(concessions: readonly AgentConcession[]): AgentConcession[] {
  return concessions.filter((c) => !c.revokedAt);
}

export function splitAction(action: string): { verb: string; pattern: string } {
  const at = action.indexOf(' ');
  if (at < 0) return { verb: '', pattern: action };
  return { verb: action.slice(0, at), pattern: action.slice(at + 1) };
}

export interface EstimateFact {
  label: string;
  value: string;
  money: boolean;
}

const MONEY = /[€$£]|\bEUR\b|\bUSD\b|\bGBP\b/;
const MAX_FACTS = 8;

export function estimateFacts(value: unknown): EstimateFact[] {
  const out: EstimateFact[] = [];
  const push = (label: string, leaf: unknown): void => {
    if (out.length >= MAX_FACTS) return;
    if (typeof leaf === 'string' && leaf.trim()) {
      out.push({ label, value: leaf, money: MONEY.test(leaf) });
      return;
    }
    if (typeof leaf === 'number' && Number.isFinite(leaf)) {
      out.push({ label, value: String(leaf), money: false });
      return;
    }
    if (typeof leaf === 'boolean') {
      out.push({ label, value: leaf ? 'yes' : 'no', money: false });
    }
  };

  for (const [key, leaf] of entriesOf(value)) {
    if (leaf !== null && typeof leaf === 'object' && !Array.isArray(leaf)) {
      for (const [inner, deep] of entriesOf(leaf)) push(`${key}.${inner}`, deep);
      continue;
    }
    push(key, leaf);
  }
  return out;
}

function entriesOf(value: unknown): [string, unknown][] {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return [];
  return Object.entries(value as Record<string, unknown>);
}

function holds(permissionCount: number): string {
  if (permissionCount === 0) {
    return 'What you hold on this instance decides what you can lend';
  }
  const plural = permissionCount === 1 ? '' : 's';
  return `You hold ${permissionCount} permission${plural} on this instance`;
}

export function ceilingSentence(isAdmin: boolean, permissionCount: number): string {
  const held = isAdmin ? 'You are an administrator on this instance' : holds(permissionCount);
  return `${held} — the grants below choose how much of that you lend out, and they cannot reach past it.`;
}
