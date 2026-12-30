import { StackInstanceState } from '../../../core/api/model/stackInstanceState';
import type { StatusTone } from '../../../ui/primitives/status';
import type { Instance } from './copies.service';
import { VERSION_SOURCES, VersionSource } from './copy-draft';

const STATES: Record<StackInstanceState, { tone: StatusTone; label: string }> = {
  requested: { tone: 'progress', label: 'Being prepared' },
  preparing: { tone: 'progress', label: 'Being prepared' },
  ready: { tone: 'success', label: 'Ready' },
  asleep: { tone: 'neutral', label: 'Asleep' },
  failed: { tone: 'error', label: 'Failed' },
  needs_check: { tone: 'warning', label: 'Data needs a check' },
  removing: { tone: 'progress', label: 'Being removed' },
  removal_blocked: { tone: 'error', label: 'Removal blocked' },
  abandoned: { tone: 'neutral', label: 'Removal given up' },
  removed: { tone: 'neutral', label: 'Removed' },
};

/** Left out by an API from before instances could sleep. */
type Sleep = Partial<Pick<Instance, 'asleep' | 'fallsAsleepAt'>>;

export function stateView({
  state,
  waitingForRoom,
  asleep,
  lastBackup,
}: Pick<Instance, 'state' | 'waitingForRoom'> & Sleep & Partial<Pick<Instance, 'lastBackup'>>): {
  tone: StatusTone;
  label: string;
} {
  if (lastBackup?.state === 'going') return { tone: 'progress', label: 'Being backed up' };
  if (lastBackup && lastBackup.state !== 'waking') {
    return { tone: 'warning', label: 'Not backed up' };
  }
  if (waitingForRoom && isPreparing(state)) {
    return { tone: 'progress', label: 'Waiting for a server' };
  }
  if (asleep && isPreparing(state)) return { tone: 'progress', label: 'Waking up' };
  if (asleep && !asleep.stopped) return { tone: 'progress', label: 'Falling asleep' };
  return stateNamed(state);
}

export function stateNamed(state: string): { tone: StatusTone; label: string } {
  return STATES[state as StackInstanceState] ?? { tone: 'neutral', label: state };
}

export const isPreparing = (state: StackInstanceState): boolean =>
  state === 'requested' || state === 'preparing';

/** Everything of it starts again on the data it had. */
export const isWaking = ({ state, asleep }: Pick<Instance, 'state'> & Sleep): boolean =>
  isPreparing(state) && !!asleep;

/** Flui is working on it, so what is on screen changes by itself. */
export const isMoving = ({
  state,
  asleep,
  realData,
}: Pick<Instance, 'state'> & Partial<Pick<Instance, 'realData'>> & Sleep): boolean =>
  isPreparing(state) ||
  state === 'removing' ||
  (state === 'asleep' && asleep?.stopped === false) ||
  !!realData?.originalStopped;

/** Somebody still wants it: it can be extended, changed and removed. */
export const isWanted = (state: StackInstanceState): boolean =>
  isPreparing(state) ||
  state === 'ready' ||
  state === 'asleep' ||
  state === 'failed' ||
  state === 'needs_check';

export function sleepText({
  state,
  asleep,
  fallsAsleepAt,
}: Pick<Instance, 'state'> & Sleep): string {
  if (state === 'asleep' && asleep) return `Since ${moment(asleep.since)}`;
  return state === 'ready' && fallsAsleepAt
    ? `Falls asleep ${timeLeft(fallsAsleepAt)} if nobody visits it`
    : '';
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export function counted(amount: number, unit: string): string {
  return `${amount} ${unit}${amount === 1 ? '' : 's'}`;
}

/** Rounded down, so it never says there is more time than there is. */
export function timeLeft(until: string, now = Date.now()): string {
  const left = Date.parse(until) - now;
  if (left <= 0) return 'any moment now';
  if (left < HOUR) return `in ${counted(Math.max(1, Math.floor(left / MINUTE)), 'minute')}`;
  if (left < 2 * DAY) return `in ${counted(Math.floor(left / HOUR), 'hour')}`;
  return `in ${counted(Math.floor(left / DAY), 'day')}`;
}

export function moment(iso: string): string {
  return new Date(iso).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function durationText(hours: number): string {
  return hours >= 24 && hours % 24 === 0 ? counted(hours / 24, 'day') : counted(hours, 'hour');
}

const USUAL_HOURS = [4, 24, 72, 168, 336];

/** The usual lengths the limits allow, the longest one, and those set already. */
export function lifetimes(maxHours: number, ...set: number[]): number[] {
  return [...new Set([...USUAL_HOURS.filter((h) => h < maxHours), maxHours, ...set])].sort(
    (a, b) => a - b,
  );
}

type Ends = Pick<Instance, 'expiresAt'> & Partial<Pick<Instance, 'goesAwayAt'>>;

/** When it goes away by itself. An older API only says its own end. */
export const goesAt = ({ goesAwayAt, expiresAt }: Ends): string => goesAwayAt ?? expiresAt;

/** Before its own end, because its pull request is closed: reopening that keeps it. */
export const goesSooner = (instance: Ends): boolean =>
  Date.parse(goesAt(instance)) < Date.parse(instance.expiresAt);

export const REOPENING_KEEPS_IT = 'Reopening it keeps the instance.';

const MORE_HOURS = [24, 72, 168];

/** New ends an instance can be given, the furthest being the one the API allows. */
export function newEnds(
  { expiresAt, latestExpiry }: Pick<Instance, 'expiresAt' | 'latestExpiry'>,
  now = Date.now(),
): { label: string; expiresAt: string }[] {
  if (!latestExpiry) return [];
  const latest = Date.parse(latestExpiry);
  const from = Math.max(Date.parse(expiresAt), now);
  if (latest <= from) return [];
  return [
    ...MORE_HOURS.filter((hours) => from + hours * HOUR < latest).map((hours) => ({
      label: `${durationText(hours)} more`,
      expiresAt: new Date(from + hours * HOUR).toISOString(),
    })),
    { label: 'As long as the limits allow', expiresAt: latestExpiry },
  ];
}

const SHORT = 12;

export function versionText(from: VersionSource, ref: string): string {
  const name = VERSION_SOURCES.find((s) => s.from === from)?.label ?? from;
  const isLong = /^(sha256:)?[0-9a-f]{20,}$/.test(ref);
  const kept = ref.startsWith('sha256:') ? 7 + SHORT : SHORT;
  const short = isLong ? `${ref.slice(0, kept)}…` : ref;
  if (from === 'current') return name;
  return `${name} ${from === 'pull_request' ? '#' : ''}${short}`;
}
