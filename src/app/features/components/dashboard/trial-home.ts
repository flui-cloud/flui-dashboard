import { SandboxTrialView } from '../../../core/services/sandbox.service';

/** The demo's fast catalog: images already on the guests' servers, running in well under a minute. */
export const STARTER_SLUGS = ['flui-lab'] as const;

/** What each starter shows a newcomer, in place of the catalog's own description. */
const STARTER_PITCH: Record<string, string> = {
  'flui-lab':
    'Buttons that make an app fail, slow down or fill its memory, with a database and a cache. Each one says where Flui shows it.',
};

export function starterPitch(entry: { slug: string; description?: string | null }): string {
  return STARTER_PITCH[entry.slug] ?? entry.description ?? '';
}

/** How many of the guest's applications get their own charts on the home. */
export const CHARTED_APPS = 3;

export interface TrialMeter {
  value: string;
  caption: string;
  /** Share of the trial gone, null before it starts. */
  percent: number | null;
  warning: boolean;
}

function shortDay(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

/** The trial as one reading: days left, and how much of it has gone. */
export function trialMeter(trial: SandboxTrialView | null): TrialMeter | null {
  if (!trial) return null;
  if (trial.suspendedAt) {
    return {
      value: 'Suspended',
      caption: 'Your applications are stopped',
      percent: null,
      warning: true,
    };
  }
  if (trial.state === 'ended') {
    return {
      value: 'Ended',
      caption: 'Your applications are stopped',
      percent: 100,
      warning: true,
    };
  }
  if (trial.state === 'waitlisted') {
    return {
      value: 'Waiting list',
      caption: `${trial.days} days, once a space is free`,
      percent: null,
      warning: false,
    };
  }
  if (!trial.startedAt || !trial.endsAt) {
    return {
      value: `${trial.days} days`,
      caption: 'Starts at your first deploy',
      percent: null,
      warning: false,
    };
  }
  const left = Math.max(0, trial.daysLeft);
  const gone = trial.days > 0 ? Math.min(100, ((trial.days - left) / trial.days) * 100) : 100;
  return {
    value: `${left} ${left === 1 ? 'day' : 'days'} left`,
    caption: `Ends ${shortDay(trial.endsAt)}`,
    percent: gone,
    warning: left <= 7,
  };
}

/** What the end does to a guest's applications; an older instance does not say for how long they stay. */
export function atTheEnd(graceDays: number | undefined): string {
  if (graceDays === undefined) return 'Applications stop. Their data is kept for a while.';
  if (graceDays === 0) return 'Applications stop and are deleted with their data.';
  return `Applications stop. Their data is kept for ${graceDays} ${graceDays === 1 ? 'day' : 'days'}, then deleted.`;
}

/** The starters the catalog offers and the trial allows, in the order above. */
export function startersOf<T extends { slug: string }>(
  catalog: readonly T[],
  excluded: readonly string[] = [],
): T[] {
  const bySlug = new Map(catalog.map((entry) => [entry.slug, entry]));
  return STARTER_SLUGS.filter((slug) => !excluded.includes(slug))
    .map((slug) => bySlug.get(slug))
    .filter((entry): entry is T => entry !== undefined);
}
