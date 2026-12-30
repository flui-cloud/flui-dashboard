import type { StatusTone } from '../../../ui/primitives/status';
import type { StackImport } from './stacks.service';

export interface ImportRow {
  readonly name: string;
  readonly source: string;
  readonly tone: StatusTone;
  readonly label: string;
  readonly message: string | null;
  /** Variables that take a value here. */
  readonly variables: readonly string[];
  readonly applicationId: string | null;
}

export interface SharedRow {
  readonly name: string;
  readonly found: boolean;
  readonly message: string | null;
}

const ACTIONS: Record<string, { tone: StatusTone; label: string }> = {
  create: { tone: 'success', label: 'Will be created' },
  finish: { tone: 'success', label: 'Will be finished' },
  exists: { tone: 'neutral', label: 'Already there' },
  included: { tone: 'neutral', label: 'Comes with it' },
  blocked: { tone: 'error', label: 'Blocked' },
  created: { tone: 'progress', label: 'Started' },
  failed: { tone: 'error', label: 'Failed' },
};

export function importRows(
  outcome: StackImport | null,
  asked: Record<string, readonly string[]>,
): ImportRow[] {
  return (outcome?.components ?? []).map((c) => ({
    name: c.name,
    source: c.source,
    message: c.message,
    variables: c.action === 'exists' || c.action === 'created' ? [] : (asked[c.name] ?? []),
    applicationId: c.applicationId,
    ...(ACTIONS[c.action] ?? { tone: 'neutral' as const, label: c.action }),
  }));
}

export function sharedRows(outcome: StackImport | null): SharedRow[] {
  return (outcome?.sharedDependencies ?? []).map(({ name, found, message }) => ({
    name,
    found,
    message,
  }));
}
