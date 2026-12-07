import { SandboxTrialView } from '../../../core/services/sandbox.service';

/** The demo's fast catalog: images already on the guests' servers, running in well under a minute. */
export const STARTER_SLUGS = ['flui-demo-activity', 'umami', 'code-server'] as const;

/** What each starter shows a newcomer, in place of the catalog's own description. */
const STARTER_PITCH: Record<string, string> = {
  'flui-demo-activity':
    'A live feed with its own database, cache and message bus. The map and the charts fill on their own.',
  umami: 'Website analytics without cookies, with its own PostgreSQL database.',
  'code-server': 'A code editor in your browser, with a terminal, behind a password.',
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
  if (trial.state === 'ended') {
    return {
      value: 'Ended',
      caption: 'Your applications are stopped',
      percent: 100,
      warning: true,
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
