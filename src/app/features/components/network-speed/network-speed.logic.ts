import { StatusTone } from '../../../ui/primitives/status';
import { LiveSample, PastSample } from './network-speed.models';

export const SHOWN_LIVE_MS = 60_000;
const VERY_CLOSE_MS = 10;
const CLOSE_MS = 40;

export interface LinkReading {
  ms: number | null;
  /** Half of the way between the quickest answer and the slowest. */
  changesBy: number | null;
  /** Percent. */
  lost: number;
}

/** Keeps the last minute of every link. */
export function addSample(kept: readonly LiveSample[], sample: LiveSample): LiveSample[] {
  const from = Date.parse(sample.at) - SHOWN_LIVE_MS;
  return [...kept.filter((s) => Date.parse(s.at) > from), sample];
}

export function readLive(samples: readonly LiveSample[]): LinkReading | null {
  if (samples.length === 0) return null;
  const answers = samples.map((s) => s.ms).filter((ms): ms is number => ms !== null);
  return {
    ms: median(answers.slice(-3)),
    changesBy: answers.length ? (Math.max(...answers) - Math.min(...answers)) / 2 : null,
    lost: ((samples.length - answers.length) / samples.length) * 100,
  };
}

export function readPast(samples: readonly PastSample[]): LinkReading | null {
  const last = samples.at(-1);
  if (!last) return null;
  const sent = samples.reduce((sum, s) => sum + s.sent, 0);
  const lost = samples.reduce((sum, s) => sum + s.lost, 0);
  return {
    ms: last.ms,
    changesBy: last.spread === null ? null : last.spread / 2,
    lost: sent ? (lost / sent) * 100 : 0,
  };
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor((sorted.length - 1) / 2)];
}

export function showMs(ms: number | null): string {
  if (ms === null) return '—';
  return ms < 20 ? ms.toFixed(1) : String(Math.round(ms));
}

export function showMegabits(speed: number): string {
  if (speed >= 1000) return `${Number((speed / 1000).toFixed(1))} Gbit/s`;
  return `${speed < 10 ? speed.toFixed(1) : Math.round(speed)} Mbit/s`;
}

export interface Said {
  label: string;
  tone: StatusTone;
}

export function distance(ms: number | null): Said {
  if (ms === null) return { label: 'No answer', tone: 'error' };
  if (ms < VERY_CLOSE_MS) return { label: 'Very close', tone: 'success' };
  if (ms < CLOSE_MS) return { label: 'Close', tone: 'success' };
  return { label: 'Far apart', tone: 'warning' };
}

const YES: Said = { label: 'Yes', tone: 'success' };

function availability(ms: number): Said {
  if (ms < VERY_CLOSE_MS) return YES;
  if (ms < CLOSE_MS) return { label: 'Yes, saves are slower', tone: 'warning' };
  return { label: 'Too far', tone: 'error' };
}

export function goodFor(ms: number | null): { what: string; says: Said }[] {
  if (ms === null) return [];
  const close = ms < CLOSE_MS;
  return [
    {
      what: 'Apps that call each other',
      says: close ? YES : { label: 'Only now and then', tone: 'warning' },
    },
    {
      what: 'High availability across both',
      says: availability(ms),
    },
    { what: 'Backups and moving an app', says: YES },
  ];
}

export interface Spot {
  x: number;
  y: number;
}

/** Where each place stands on the map, in percent. */
export function spots(count: number): Spot[] {
  if (count === 1) return [{ x: 50, y: 50 }];
  if (count === 2) {
    return [
      { x: 18, y: 50 },
      { x: 82, y: 50 },
    ];
  }
  if (count === 3) {
    return [
      { x: 17, y: 23 },
      { x: 17, y: 77 },
      { x: 83, y: 50 },
    ];
  }
  return Array.from({ length: count }, (_, i) => {
    const turn = (2 * Math.PI * i) / count - Math.PI / 2 - Math.PI / count;
    return { x: 50 + 34 * Math.cos(turn), y: 50 + 33 * Math.sin(turn) };
  });
}

export interface Chart {
  /** One line for each stretch without a gap. */
  lines: string[];
  best: number;
  worst: number;
}

/** Each measure at its own time, in a box of 300 by 100; a lost one leaves a gap. */
export function chartOf(samples: readonly LiveSample[], from: number, to: number): Chart | null {
  const answers = samples.filter((s) => s.ms !== null).map((s) => s.ms!);
  if (answers.length < 2) return null;
  const best = Math.min(...answers);
  const worst = Math.max(...answers);
  const room = Math.max(worst - best, best * 0.05, 0.1);
  const floor = best - room * 0.4;
  const top = worst + room * 0.25;
  const lines: string[] = [];
  let line: string[] = [];
  const close = () => {
    if (line.length > 1) lines.push(line.join(' '));
    line = [];
  };
  for (const { at, ms } of samples) {
    if (ms === null) {
      close();
      continue;
    }
    const x = Math.min(300, Math.max(0, ((Date.parse(at) - from) / (to - from)) * 300));
    line.push(`${x.toFixed(1)},${(100 - ((ms - floor) / (top - floor)) * 100).toFixed(1)}`);
  }
  close();
  return { lines, best, worst };
}
