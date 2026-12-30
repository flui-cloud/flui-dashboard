import { HttpErrorResponse } from '@angular/common/http';
import type { StatusTone } from '../../../ui/primitives/status';
import type { PreviewSettings, PreviewSwitch } from './previews-draft';
import type { Previews, PreviewsPlan, PullRequest, SavedPreviews } from './previews.service';
import { durationText, stateNamed } from './instance-view';
import {
  NOT_REACHED,
  hasCode,
  isUnanswered,
  isWithoutStacks,
  stackErrorText,
} from './stack-errors';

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

export const pullRequestState = ({ state }: PullRequest, inDoubt = false): Shown =>
  inDoubt && (state === 'watched' || state === 'waiting')
    ? stateNamed('needs_check')
    : (STATES[state] ?? { tone: 'neutral', label: state });
export const workflowState = ({ workflow }: Previews['components'][number]): Shown =>
  WORKFLOWS[workflow] ?? { tone: 'neutral', label: workflow };

/** Flui looks again by itself, so what is on screen changes by itself. */
export const goesOn = ({ state }: PullRequest): boolean =>
  state === 'building' || state === 'waiting';

export const RUN_LAST_COMMIT = 'Run the last commit';

/** What asking again is called, for a pull request that has nothing, stopped, or waits for a look at its data. */
export function askAgain({ state, instanceId }: PullRequest, inDoubt = false): string | null {
  if (state === 'stopped') return 'Try again';
  if (inDoubt) return state === 'watched' || state === 'waiting' ? RUN_LAST_COMMIT : null;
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

/** One thing Flui does, or a limit it keeps to. What costs data is marked. */
export interface PreviewRule {
  readonly when: string;
  readonly what: string;
  readonly loses?: boolean;
}

type Rules = Pick<Previews, PreviewSwitch> & Partial<PreviewSettings>;

/** What Flui does by itself with these settings, a line each. */
export function previewRules(
  settings: Rules,
  clusterName: (id: string) => string | undefined,
): PreviewRule[] {
  const { create, update, remove, recreate, comment, lastBackup, hours, clusterId } = settings;
  const wait = settings.removeAfterHours;
  const removed = wait ? `Removed after ${durationText(wait)}` : 'Removed';
  const place = clusterId
    ? (clusterName(clusterId) ?? 'A cluster you may not see')
    : 'Cluster of the stack';
  return [
    ...(create ? [{ when: 'Opened', what: 'New instance' }] : []),
    ...(update ? [{ when: 'New commit', what: 'Updated' }] : []),
    ...(update && settings.onForcePush === 'recreate'
      ? [{ when: 'History rewritten', what: 'Its data is lost', loses: true }]
      : []),
    ...(remove
      ? [
          lastBackup
            ? { when: 'Closed', what: removed }
            : { when: 'Closed', what: `${removed}, with its data`, loses: true },
        ]
      : []),
    ...(recreate ? [{ when: 'Reopened', what: 'Made again' }] : []),
    ...(comment ? [{ when: 'Comment', what: 'On the pull request' }] : []),
    ...(lastBackup
      ? [{ when: 'Before removal', what: 'Database backup where possible, kept 30 days' }]
      : []),
    { when: 'Lasts', what: hours ? `${durationText(hours)}, then removed` : 'As other instances' },
    { when: 'Runs on', what: place },
  ];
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
type Removal = Pick<PreviewsPlan, 'lastBackup' | 'removesNow'>;

const saysNothing = ({ backedUp }: Gone): boolean => backedUp === undefined;

/** What becomes of one and of its databases. An older API does not tell whether one without a backup stays. */
type Fate = 'kept' | 'stays' | 'lost' | 'maybe' | 'unknown' | 'hidden';

const fateOf = ({ backedUp, stays }: Gone): Fate => {
  if (stays) return 'stays';
  if (backedUp === null) return stays === null ? 'hidden' : 'unknown';
  if (backedUp) return 'kept';
  return stays === false ? 'lost' : 'maybe';
};

const FATES: Record<Fate, Shown> = {
  kept: { tone: 'success', label: 'Backed up first' },
  stays: { tone: 'neutral', label: 'Stays until you choose' },
  lost: { tone: 'warning', label: 'Removed, no backup' },
  maybe: { tone: 'warning', label: 'Not backed up, may be lost' },
  unknown: { tone: 'neutral', label: 'Backup unknown' },
  hidden: { tone: 'neutral', label: 'May go' },
};

/**
 * What becomes of each that is named. Null when nothing is to be said of any: an older API does
 * not, and without backups there is nothing to tell apart.
 */
export function backupStates({ lastBackup, removesNow }: Removal): Shown[] | null {
  const gone = removesNow ?? [];
  if (gone.some(saysNothing) || !(lastBackup || gone.some((g) => g.backedUp || g.stays))) {
    return null;
  }
  return gone.map((one) => FATES[fateOf(one)]);
}

export const NEVER_BACKED_UP =
  'Flui removes these without a backup: one with code of another repository, one with data of the original that is not anonymized or with a key of the original, one that never became ready, and one without PostgreSQL or MariaDB.';

/** What saving does to the instances that may go, and what somebody says yes to. */
export function removalText({ lastBackup, removesNow }: Removal): {
  readonly title: string;
  readonly yes: string;
} {
  const all = removesNow ?? [];
  if (!all.length || all.some(saysNothing)) return untoldText(all.length, !!lastBackup);
  const count = (fate: Fate): number => all.filter((one) => fateOf(one) === fate).length;
  const [stays, kept, hidden] = [count('stays'), count('kept'), count('hidden')];
  const going = all.length - stays - hidden;
  const loseThem = lastBackup || kept ? EVEN_WITHOUT : 'Remove them with their data';
  const untilYouChoose = `${stays === 1 ? 'stays' : 'stay'} until you choose`;
  const andStay = stays ? `. ${stays} ${untilYouChoose}` : '';
  if (!going && !hidden) {
    return {
      title: `${instances(stays)} ${untilYouChoose}`,
      yes: 'Leave them there until I choose',
    };
  }
  if (!going) {
    return { title: `${instances(hidden)} may go, not visible to you${andStay}`, yes: loseThem };
  }
  const andMayGo = hidden ? `. ${hidden} may go, not visible to you` : '';
  const after = andMayGo + andStay;
  const title = `${goAway(going)} away now`;
  if (kept === going) {
    return {
      title: `${title}, databases backed up first${after}`,
      yes: hidden ? EVEN_WITHOUT : 'Back them up and remove them',
    };
  }
  if (!lastBackup && !kept) {
    return { title: `${title}, with their data${after}`, yes: loseThem };
  }
  return { title: `${title}, ${withoutBackup(count, going)}${after}`, yes: loseThem };
}

/** Flui did not say what becomes of each. */
function untoldText(howMany: number, lastBackup: boolean): { title: string; yes: string } {
  const who = howMany ? `${goAway(howMany)} away now` : 'Some instances may go away now';
  return lastBackup
    ? { title: `${who}, backed up where possible`, yes: EVEN_WITHOUT }
    : { title: `${who}, with their data`, yes: 'Remove them with their data' };
}

const withoutBackup = (count: (fate: Fate) => number, going: number): string =>
  [
    { of: count('lost'), what: 'without a backup' },
    { of: count('maybe'), what: 'maybe without a backup' },
    { of: count('unknown'), what: 'with backup unknown' },
  ]
    .filter(({ of }) => of)
    .map(({ of, what }) => (of === going ? what : `${of} ${what}`))
    .join(', ');

const EVEN_WITHOUT = 'Remove them, even without a backup';
const instances = (count: number): string => `${count} ${count === 1 ? 'instance' : 'instances'}`;
const goAway = (count: number): string => `${instances(count)} ${count === 1 ? 'goes' : 'go'}`;

/** Somebody agreed to lose some instances, and by now others would go as well. */
export const wouldRemoveMore = (error: unknown): boolean =>
  hasCode(error, 'STACK_PREVIEWS_REMOVE_MORE');

export const isPullRequestClosed = (error: unknown): boolean =>
  hasCode(error, 'PREVIEW_PULL_REQUEST_CLOSED');

/** Of a plan, which changes nothing: asking again is all there is to do. */
export const previewPlanErrorText = (error: unknown, doing: PreviewAct): string =>
  isUnanswered(error) ? NOT_REACHED : previewErrorText(error, doing);

/** Of the previews, or of the forks alone, which come with no notes. */
export type SavedSettings = Pick<SavedPreviews, 'problem' | 'changed'> &
  Partial<Pick<SavedPreviews, 'notes' | 'noted' | 'lastBackup' | 'removesNow'>>;

/** Something is left for a person to do or to know, so it stays on screen. */
export const needsAHand = ({ problem, notes, changed }: SavedSettings): boolean =>
  !!problem || !!notes?.length || changed.some((c) => c.pullRequestUrl || c.left.length > 0);
