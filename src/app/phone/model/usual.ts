export interface Point {
  readonly at: number;
  readonly value: number | null;
}

/** Where most of the last day was, and its middle. */
export interface Usual {
  readonly low: number;
  readonly high: number;
  readonly middle: number;
}

export const SHOWN_MS = 3 * 60 * 60_000;
/** What is happening now must not count as what usually happens. */
const RECENT_MS = 90 * 60_000;
const ENOUGH = 12;

export function usualOf(points: readonly Point[], now = Date.now()): Usual | null {
  const before = points
    .filter((p) => now - p.at > RECENT_MS)
    .flatMap((p) => (p.value === null ? [] : [p.value]))
    .sort((a, b) => a - b);
  if (before.length < ENOUGH) return null;
  const share = (s: number) => before[Math.round((before.length - 1) * s)];
  return { low: share(0.1), high: share(0.9), middle: share(0.5) };
}

export function lately(points: readonly Point[], now = Date.now(), span = SHOWN_MS): Point[] {
  return points.filter((p) => now - p.at <= span);
}

export function lastValue(points: readonly Point[]): number | null {
  for (let i = points.length - 1; i >= 0; i--) if (points[i].value !== null) return points[i].value;
  return null;
}

/** Nobody notices less than this, however unusual it is. */
const SLOW_SECONDS = 0.5;
const SLOW_TIMES = 2;

export function isSlow(seconds: number | null, usual: Usual | null): boolean {
  if (seconds === null || !usual || seconds < SLOW_SECONDS) return false;
  return seconds > usual.high * SLOW_TIMES;
}

export const worthALook = (seconds: number | null): boolean =>
  seconds !== null && seconds >= SLOW_SECONDS;

export function timesUsual(value: number, usual: Usual): number | null {
  const times = usual.middle > 0 ? value / usual.middle : 0;
  return times >= 2 ? Math.round(times) : null;
}

export function sayDuration(seconds: number): string {
  if (seconds < 0.9995) return `${Math.round(seconds * 1000)} ms`;
  return `${seconds < 10 ? seconds.toFixed(1) : Math.round(seconds)} s`;
}

export function sayPercent(value: number): string {
  return value > 0 && value < 1 ? `${value.toFixed(1)}%` : `${Math.round(value)}%`;
}

export function sayAgo(at: number, now = Date.now()): string {
  const minutes = Math.round((now - at) / 60_000);
  if (minutes < 6) return 'now';
  return minutes < 90 ? `${minutes} min ago` : `${Math.round(minutes / 60)} h ago`;
}
