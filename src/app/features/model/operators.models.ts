import { OperatorDto } from '../../core/api/model/operatorDto';
import { OperatorRunDto } from '../../core/api/model/operatorRunDto';
import { StatusTone } from '../../ui/primitives/status';
import { AgentProposal, isProposalLive, outcomeOf } from './agent-cycle.models';

export interface Shown {
  readonly tone: StatusTone;
  readonly label: string;
  readonly icon: string;
}

export const ACTION_ICONS: Record<string, string> = {
  restart: 'lucideRotateCw',
  start: 'lucidePlay',
  copies: 'lucideCopyPlus',
  rollback: 'lucideUndo2',
  memory: 'lucideMemoryStick',
};

export const WATCH_ICONS: Record<string, string> = {
  crash: 'lucideCircleX',
  alert: 'lucideBellRing',
  person: 'lucideUser',
};

export const LIMIT_LABELS: Record<string, string> = {
  runsPerDay: 'Runs a day',
  tokensPerDay: 'AI tokens a day',
  triesPerProblem: 'Tries for one problem',
  pauseMinutes: 'Minutes between looks',
};

const SUSPENDED: Record<string, string> = {
  person: 'Paused',
  owner_blocked: 'Stopped with your account',
  key_revoked: 'Stopped, key revoked',
};

export function stateOf(
  operator: Pick<OperatorDto, 'suspendedReason' | 'working' | 'watches'>,
): Shown {
  const { suspendedReason, working, watches } = operator;
  if (suspendedReason) {
    return {
      tone: suspendedReason === 'person' ? 'neutral' : 'warning',
      label: SUSPENDED[suspendedReason] ?? 'Paused',
      icon: 'lucidePause',
    };
  }
  if (working) return { tone: 'progress', label: 'Looking now', icon: 'lucideLoaderCircle' };
  return watches.length
    ? { tone: 'success', label: 'On watch', icon: 'lucideEye' }
    : { tone: 'neutral', label: 'When you ask', icon: 'lucideEye' };
}

const REASONS: Record<string, string> = {
  over: 'It was already over',
  gave_up: 'Keeps coming back, needs you',
  refused_before: 'You said no before',
  budget: 'AI share for today used up',
  daily_runs: 'Runs for today used up',
  waited_too_long: 'Waited too long',
  no_access: 'Cannot reach the application',
  suspended: 'Paused',
  interrupted: 'Interrupted',
  no_model: 'No AI model to work with',
  no_answer: 'Found no answer',
};

const NEEDS_YOU = new Set(['gave_up', 'no_access', 'no_model']);

export function requestOf(run: OperatorRunDto): AgentProposal | null {
  return (run.request as unknown as AgentProposal) ?? null;
}

export function waitsForYou(run: OperatorRunDto): boolean {
  const request = requestOf(run);
  return !!request && isProposalLive(request);
}

/** How a run stands. For a change it is what Flui checked, never what the Operator says. */
export function resultOf(run: OperatorRunDto): Shown {
  if (waitsForYou(run)) {
    return { tone: 'warning', label: 'Needs your answer', icon: 'lucideHand' };
  }
  const request = requestOf(run);
  if (request) {
    const { tone, label } = outcomeOf(request);
    return { tone, label, icon: ICON_OF[tone] };
  }
  if (run.status === 'queued') {
    return { tone: 'neutral', label: 'In line', icon: 'lucideClock' };
  }
  if (run.status === 'running') {
    return { tone: 'progress', label: 'Looking', icon: ICON_OF.progress };
  }
  if (run.status === 'done') {
    return run.conclusion?.verdict === 'needs_person'
      ? { tone: 'warning', label: 'Needs you', icon: ICON_OF.warning }
      : { tone: 'success', label: 'Nothing to do', icon: ICON_OF.success };
  }
  const reason = run.reason ?? '';
  const label = REASONS[reason] ?? 'Stopped';
  if (NEEDS_YOU.has(reason)) return { tone: 'warning', label, icon: ICON_OF.warning };
  return run.status === 'failed'
    ? { tone: 'error', label, icon: ICON_OF.error }
    : { tone: 'neutral', label, icon: 'lucideCircleMinus' };
}

const ICON_OF: Record<StatusTone, string> = {
  success: 'lucideCheck',
  warning: 'lucideTriangleAlert',
  error: 'lucideX',
  neutral: 'lucideCircleMinus',
  progress: 'lucideLoaderCircle',
};

export function isGoingOn(run: OperatorRunDto): boolean {
  if (run.status === 'queued' || run.status === 'running') return true;
  const command = run.request?.command;
  return waitsForYou(run) || (!!command && !command.finished && command.status !== 'UNCERTAIN');
}

export function percent(used: number, of: number): number {
  return of > 0 ? Math.min(100, Math.round((used / of) * 100)) : 0;
}

/** What an Operator found, as text for a coding agent. It is a report, never an order. */
export function handoffOf(run: Pick<OperatorRunDto, 'application' | 'trigger' | 'conclusion'>): {
  title: string;
  text: string;
} {
  const { headline, cause, advice } = run.conclusion ?? {};
  const text = [
    `Application: ${run.application.name}.`,
    `Problem: ${run.trigger.title}.`,
    headline && `What was found: ${headline}`,
    cause && `Why: ${cause}`,
    advice && `Suggested: ${advice}`,
  ];
  return { title: headline ?? run.trigger.title, text: text.filter(Boolean).join('\n') };
}
