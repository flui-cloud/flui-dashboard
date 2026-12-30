import { LogEventDto } from '../../core/api/model/logEventDto';
import { LogLineDto } from '../../core/api/model/logLineDto';
import { LogSourceCountDto } from '../../core/api/model/logSourceCountDto';
import { LogSourceDto } from '../../core/api/model/logSourceDto';

export type LogFloor = 'all' | 'warning' | 'error';

export const LOG_FLOORS: readonly { value: LogFloor; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'warning', label: 'Warnings' },
  { value: 'error', label: 'Errors' },
];

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;

export const LOG_RANGES = [
  { value: '15m', label: 'Last 15 minutes', ms: 15 * MINUTE_MS },
  { value: '1h', label: 'Last hour', ms: HOUR_MS },
  { value: '4h', label: 'Last 4 hours', ms: 4 * HOUR_MS },
  { value: '24h', label: 'Last 24 hours', ms: 24 * HOUR_MS },
  { value: '7d', label: 'Last 7 days', ms: 7 * 24 * HOUR_MS },
] as const;
export type LogRange = (typeof LOG_RANGES)[number]['value'];

/** From one moment to another, as ISO 8601. */
export interface Span {
  readonly from: string;
  readonly to: string;
}

export const spanOf = (range: LogRange, now = Date.now()): Span => ({
  from: new Date(now - LOG_RANGES.find((r) => r.value === range)!.ms).toISOString(),
  to: new Date(now).toISOString(),
});

export const around = (at: string, minutes = 5, now = Date.now()): Span => {
  const then = Date.parse(at);
  return {
    from: new Date(then - minutes * MINUTE_MS).toISOString(),
    to: new Date(Math.min(then + minutes * MINUTE_MS, now)).toISOString(),
  };
};

/** Asked for by an address: both ends, or nothing. */
export function spanFrom(params: { get(name: string): string | null }): Span | null {
  const from = params.get('from') ?? params.get('start') ?? '';
  const to = params.get('to') ?? params.get('end') ?? '';
  if (!(Date.parse(from) < Date.parse(to))) return null;
  return { from, to };
}

const SOURCE = /^(application|server|flui)\//;

export interface LogsAsked {
  readonly span: Span | null;
  readonly range: LogRange;
  readonly floor: LogFloor;
  readonly search: string;
  readonly source: string | null;
}

/** What the address of a page of lines asks for. */
export function askedIn(params: { get(name: string): string | null }): LogsAsked {
  const level = params.get('level');
  const source = params.get('source');
  return {
    span: spanFrom(params),
    range: LOG_RANGES.find((r) => r.value === params.get('range'))?.value ?? '1h',
    floor: level === 'warning' || level === 'error' ? level : 'all',
    search: params.get('search') ?? '',
    source: source && SOURCE.test(source) ? source : null,
  };
}

export const sourceKey = ({ kind, id }: Pick<LogSourceDto, 'kind' | 'id'>): string =>
  `${kind}/${id ?? ''}`;

/** What a page is about, whatever is picked in it. */
export interface LogScope {
  readonly applications?: readonly string[];
  readonly servers?: readonly string[];
  readonly flui?: boolean;
  readonly clusterId?: string;
}

/** The part of a question that says whose lines. Null when nothing was left to read. */
export function pickedScope(scope: LogScope, picked: ReadonlySet<string> | null): LogScope | null {
  if (!picked) return scope;
  if (!picked.size) return null;
  const of = (kind: string) =>
    [...picked]
      .filter((key) => key.startsWith(`${kind}/`))
      .map((key) => key.slice(kind.length + 1));
  const [applications, servers] = [of('application'), of('server')];
  return {
    clusterId: scope.clusterId,
    ...(applications.length && { applications }),
    ...(servers.length && { servers }),
    ...(picked.has('flui/') && { flui: true }),
  };
}

const LONGEST_SEARCH = 200;

/** What is asked for of what was typed. */
export const searched = (words: string): string => words.trim().slice(0, LONGEST_SEARCH);

/** What stands in the field: a space at the end stays while somebody is typing. */
export const typedWords = (search: string, before?: { value: string }): string =>
  before && searched(before.value) === search ? before.value : search;

export type LogLine = LogLineDto;
export type LogEvent = LogEventDto;

const TOGETHER_MS = 10 * MINUTE_MS;

const likeness = ({ source, part, level, text }: LogLine): string =>
  [
    sourceKey(source),
    source.kind === 'application' ? '' : part,
    level,
    source.kind === 'server' ? text.replaceAll(/\b\d{4,}\b/g, '#') : text,
  ].join('\n');

/** A line that came back while it was already here: the same instant, the same words. */
export const lineKey = ({ ns, source, text }: LogLine): string =>
  `${ns}/${sourceKey(source)}/${text}`;

/** It stays the same while the line is written again, so that what is open stays open. */
export const rowKey = (line: LogLine): string => `${line.firstAt}/${likeness(line)}`;

/**
 * New lines on top of what is shown, put together as the server does: the same
 * line again within ten minutes is one, with how many times.
 */
export function withNew(shown: readonly LogLine[], fresh: readonly LogLine[]): LogLine[] {
  const out = [...shown];
  const latest = new Map<string, number>();
  for (let i = out.length - 1; i >= 0; i--) latest.set(likeness(out[i]), i);
  const oldestFirst = [...fresh].sort((a, b) => (BigInt(a.ns) < BigInt(b.ns) ? -1 : 1));
  for (const line of oldestFirst) {
    const like = likeness(line);
    const at = latest.get(like);
    const known = at === undefined ? null : out[at];
    if (
      at === undefined ||
      !known ||
      Date.parse(line.at) - Date.parse(known.firstAt) > TOGETHER_MS
    ) {
      latest.set(like, out.push(line) - 1);
      continue;
    }
    const newest = BigInt(line.ns) > BigInt(known.ns) ? line : known;
    out[at] = { ...newest, times: known.times + 1, firstAt: earlier(known.firstAt, line.firstAt) };
  }
  return out.sort((a, b) => (BigInt(a.ns) < BigInt(b.ns) ? 1 : -1));
}

/** Older lines below what is shown, without the ones a row above has counted already. */
export function withOlder(shown: readonly LogLine[], older: readonly LogLine[]): LogLine[] {
  const since = new Map<string, number>();
  for (const line of shown) {
    const like = likeness(line);
    since.set(like, Math.min(since.get(like) ?? Infinity, Date.parse(line.firstAt)));
  }
  return [
    ...shown,
    ...older.filter((line) => Date.parse(line.firstAt) < (since.get(likeness(line)) ?? Infinity)),
  ];
}

const earlier = (a: string, b: string) => (Date.parse(a) < Date.parse(b) ? a : b);

export type LogRow =
  | { readonly kind: 'line'; readonly key: string; readonly at: number; readonly line: LogLine }
  | { readonly kind: 'event'; readonly key: string; readonly at: number; readonly event: LogEvent };

/** Lines and what happened meanwhile, newest first. Below the last line read there are more, so nothing is told there yet. */
export function rowsOf(
  lines: readonly LogLine[],
  events: readonly LogEvent[],
  more: boolean,
): LogRow[] {
  const last = more ? Date.parse(lines.at(-1)?.at ?? '') : Number.NEGATIVE_INFINITY;
  const rows: LogRow[] = [
    ...lines.map((line) => ({
      kind: 'line' as const,
      key: rowKey(line),
      at: Date.parse(line.at),
      line,
    })),
    ...events
      .map((event) => ({
        kind: 'event' as const,
        key: `${event.kind}/${event.id}`,
        at: Date.parse(event.at),
        event,
      }))
      .filter((row) => !(row.at < last)),
  ];
  return rows.sort((a, b) => b.at - a.at);
}

const SIGN_INS = new Set(['server_attempts', 'server_access']);

export const eventIcon = ({ kind, cause, short, severity }: LogEvent): string => {
  if (kind === 'solved') return 'lucideCircleCheck';
  if (kind === 'change') return short === 'Update' ? 'lucideRocket' : 'lucideRefreshCw';
  if (SIGN_INS.has(cause ?? '')) return 'lucideLogIn';
  return severity === 'critical' ? 'lucideCircleX' : 'lucideTriangleAlert';
};

export type EventTone = 'bad' | 'warn' | 'plain';

export const eventTone = ({ kind, severity }: LogEvent): EventTone => {
  if (kind !== 'problem' || severity === 'info') return 'plain';
  return severity === 'critical' ? 'bad' : 'warn';
};

export interface EventWay {
  readonly label: string;
  readonly link: string;
  readonly query?: Record<string, string>;
}

/** The page that tells the whole of it, when there is one this person may open. */
export function eventWay({ at, kind, cause, source }: LogEvent): EventWay | null {
  if (!source || kind === 'solved') return null;
  if (source.kind === 'application') {
    const app = `/apps/applications/${source.id}`;
    return kind === 'change'
      ? { label: 'See the change', link: `${app}/revisions` }
      : { label: 'Open the problem', link: `${app}/problems` };
  }
  if (!source.clusterId) return null;
  if (source.kind === 'server' && source.id && SIGN_INS.has(cause ?? '')) {
    const { from, to } = around(at, 15);
    return {
      label: cause === 'server_attempts' ? 'See who tried' : 'See who got in',
      link: signInsLink(source.clusterId, source.name),
      query: { from, to },
    };
  }
  return { label: 'Open the problem', link: `/cluster/${source.clusterId}/problems` };
}

export const signInsLink = (clusterId: string, server: string): string =>
  `/logs/sign-ins/${clusterId}/${encodeURIComponent(server)}`;

/** "14:37:58", with the day once it is not today. */
export function sayMoment(at: string | number, now = Date.now(), seconds = true): string {
  const then = new Date(at);
  const today = then.toDateString() === new Date(now).toDateString();
  return then.toLocaleString('en-GB', {
    ...(today ? {} : { day: 'numeric', month: 'short' }),
    hour: '2-digit',
    minute: '2-digit',
    ...(seconds && { second: '2-digit' }),
  });
}

export const saySpan = ({ from, to }: Span): string =>
  `${sayMoment(from, Date.now(), false)} to ${sayMoment(to, Date.now(), false)}`;

/** Who wrote it, for a page where the application or the server is known already. */
export function partName({ source, part }: LogLine, copies: readonly string[]): string {
  if (source.kind === 'application') {
    const n = copies.indexOf(part ?? '');
    return n < 0 ? '' : `Copy ${n + 1}`;
  }
  if (/^sshd/.test(part ?? '')) return 'Sign-ins';
  return part || 'System';
}

export const LEVEL_WORD: Record<LogLineDto.LevelEnum, string> = {
  error: 'Error',
  warning: 'Warning',
  info: 'Info',
  debug: 'Debug',
};

export interface SourceGroup {
  readonly label: string;
  readonly items: readonly LogSourceCountDto[];
  /** They wrote nothing in this range. */
  readonly quiet: readonly LogSourceCountDto[];
}

const GROUPS = [
  { kind: 'application', label: 'Applications' },
  { kind: 'server', label: 'Servers' },
  { kind: 'flui', label: 'Platform' },
] as const;

const wrote = (s: LogSourceCountDto) => s.errors + s.warnings + s.others > 0;

/** The ones with something wrong come first; the silent ones stay out of the way. */
export function sourceGroups(sources: readonly LogSourceCountDto[]): SourceGroup[] {
  return GROUPS.flatMap(({ kind, label }) => {
    const all = sources
      .filter((s) => s.kind === kind)
      .sort(
        (a, b) => b.errors - a.errors || b.warnings - a.warnings || a.name.localeCompare(b.name),
      );
    if (!all.length) return [];
    const loud = all.filter(wrote);
    return [{ label, items: loud, quiet: all.filter((s) => !wrote(s)) }];
  });
}

export const logText = (line: LogLine): string =>
  `${line.at} ${LEVEL_WORD[line.level].toUpperCase()} ${line.source.name}${line.part ? ` [${line.part}]` : ''} ${line.text}${line.times > 1 ? ` (${line.times} times since ${line.firstAt})` : ''}`;
