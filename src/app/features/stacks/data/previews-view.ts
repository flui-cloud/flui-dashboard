import { HttpErrorResponse } from '@angular/common/http';
import type { StatusTone } from '../../../ui/primitives/status';
import type { PreviewSettings } from './previews-draft';
import type { Previews, PreviewsPlan, PullRequest, SavedPreviews } from './previews.service';
import { durationText } from './instance-view';
import { NOT_REACHED, isUnanswered, isWithoutStacks, stackErrorText } from './stack-errors';

type Shown = Readonly<{ tone: StatusTone; label: string }>;

const STATES: Record<PullRequest['state'], Shown> = {
  watched: { tone: 'neutral', label: 'Nothing to do now' },
  building: { tone: 'progress', label: 'Being built' },
  waiting: { tone: 'warning', label: 'Waiting' },
  stopped: { tone: 'error', label: 'Stopped' },
  closed: { tone: 'neutral', label: 'Closed' },
  not_followed: { tone: 'neutral', label: 'Not followed any more' },
};

const WORKFLOWS: Record<Previews['components'][number]['workflow'], Shown> = {
  installed: { tone: 'success', label: 'Set up' },
  missing: { tone: 'neutral', label: 'Not set up' },
  not_possible: { tone: 'neutral', label: 'Not possible' },
};

export const pullRequestState = ({ state }: PullRequest): Shown =>
  STATES[state] ?? { tone: 'neutral', label: state };
export const workflowState = ({ workflow }: Previews['components'][number]): Shown =>
  WORKFLOWS[workflow] ?? { tone: 'neutral', label: workflow };

/** Flui looks again by itself, so what is on screen changes by itself. */
export const goesOn = ({ state }: PullRequest): boolean =>
  state === 'building' || state === 'waiting';

/** What asking again is called, for a pull request that has nothing or stopped. */
export function askAgain({ state, instanceId }: PullRequest): string | null {
  if (state === 'stopped') return 'Try again';
  return state === 'watched' && !instanceId ? 'Preview' : null;
}

export const shortCommit = (commit: string): string => commit.slice(0, 7);

export const pullRequestUrl = ({
  repository,
  number,
}: Pick<PullRequest, 'repository' | 'number'>): string =>
  `https://github.com/${repository}/pull/${number}`;

export const repositoriesOf = ({ components }: Previews): string[] => [
  ...new Set(
    components.flatMap((c) => (c.workflow === 'installed' && c.repository ? [c.repository] : [])),
  ),
];

/** Nothing was ever set up, so there is nothing to show but what it is for. */
export const isUntouched = (previews: Previews, on: boolean): boolean =>
  !on && !repositoriesOf(previews).length && !previews.pullRequests.length && !previews.forks;

export function placeText(
  { hours, clusterId }: Pick<PreviewSettings, 'hours' | 'clusterId'>,
  clusterName: (id: string) => string | undefined,
): string {
  const life = hours ? durationText(hours) : 'as long as any temporary instance';
  const place = clusterId
    ? (clusterName(clusterId) ?? 'a cluster you may not see')
    : 'the cluster of the stack';
  return `Each lasts ${life} and runs on ${place}.`;
}

export type PreviewAct = 'read' | 'change' | 'ask' | 'forks';

const NOT_ALLOWED: Record<PreviewAct, string> = {
  read: 'You may not see the previews of this stack.',
  change: 'You may not change the previews of this stack.',
  ask: 'You may not create temporary instances here.',
  forks: 'Only an administrator of Flui can allow pull requests from forks.',
};

/** In one sentence, what stands in the way. The API words what GitHub and the pull request say. */
export function previewErrorText(error: unknown, doing: PreviewAct): string {
  if (error instanceof HttpErrorResponse) {
    if (isWithoutStacks(error)) {
      return 'This Flui cannot preview pull requests yet. Update it to use them.';
    }
    if (error.status === 403) return NOT_ALLOWED[doing];
    const said = (error.error as { message?: unknown } | null)?.message;
    if (error.status === 404 && typeof said === 'string' && said) return said;
  }
  return stackErrorText(error, { doing: doing === 'read' ? 'read' : 'change' });
}

type Gone = NonNullable<PreviewsPlan['removesNow']>[number];

/** Null when nothing is to be said of each: an older API does not, and without backups there is nothing to tell apart. */
export function backupTexts({ lastBackup, removesNow }: PreviewsPlan): string[] | null {
  const gone = removesNow ?? [];
  if (gone.some(saysNothing) || !(lastBackup || gone.some((g) => g.backedUp))) return null;
  return gone.map((one) => {
    if (one.backedUp) return 'Backed up first.';
    const hidden = lastBackup && !one.instanceId ? 'You may not see why.' : '';
    return `Not backed up. ${one.notBackedUpBecause ?? hidden}`.trim();
  });
}

const saysNothing = ({ backedUp }: Gone): boolean => backedUp === undefined;

export const NEVER_BACKED_UP =
  'Flui removes these without a backup: one with code of another repository, one with data of the original that is not anonymized or with a key of the original, one that never became ready, and one without PostgreSQL or MariaDB.';

/**
 * What saving does to the instances that may go, and what somebody says yes to. One that is not
 * backed up may also stay until somebody chooses, which only its reason tells.
 */
export function removalText({ lastBackup, removesNow }: PreviewsPlan): {
  readonly title: string;
  readonly yes: string;
} {
  const gone = removesNow ?? [];
  if (!gone.length || gone.some(saysNothing)) {
    const how = lastBackup
      ? ', after a backup where one can be made'
      : ' at once, with the data inside them';
    return {
      title: `Saving this ${gone.length ? 'removes' : 'may remove'} instances${how}`,
      yes: `Remove them${how}.`,
    };
  }
  const backedUp = gone.filter((g) => g.backedUp).length;
  if (backedUp === gone.length) {
    return {
      title: 'Saving this removes instances, after a backup of their databases',
      yes: 'Remove these instances after a backup of their databases.',
    };
  }
  if (backedUp) {
    return {
      title: 'Saving this removes instances, and some may go without a backup',
      yes: 'Remove these instances, even those that go without a backup.',
    };
  }
  return lastBackup
    ? {
        title: 'Saving this may remove instances without a backup',
        yes: 'Remove these instances, even without a backup.',
      }
    : {
        title: 'Saving this removes instances at once, with the data inside them',
        yes: 'Remove these instances at once, with the data inside them.',
      };
}

/** Somebody agreed to lose some instances, and by now others would go as well. */
export const wouldRemoveMore = (error: unknown): boolean =>
  error instanceof HttpErrorResponse &&
  (error.error as { code?: unknown } | null)?.code === 'STACK_PREVIEWS_REMOVE_MORE';

/** Of a plan, which changes nothing: asking again is all there is to do. */
export const previewPlanErrorText = (error: unknown, doing: PreviewAct): string =>
  isUnanswered(error) ? NOT_REACHED : previewErrorText(error, doing);

/** Of the previews, or of the forks alone, which come with no notes. */
export type SavedSettings = Pick<SavedPreviews, 'problem' | 'changed'> &
  Partial<Pick<SavedPreviews, 'notes'>>;

/** Something is left for a person to do or to know, so it stays on screen. */
export const needsAHand = ({ problem, notes, changed }: SavedSettings): boolean =>
  !!problem || !!notes?.length || changed.some((c) => c.pullRequestUrl || c.left.length > 0);
