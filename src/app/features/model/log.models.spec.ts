import {
  LogEvent,
  LogLine,
  askedIn,
  eventWay,
  pickedScope,
  rowsOf,
  sourceGroups,
  withNew,
  withOlder,
} from './log.models';

const server = { kind: 'server' as const, id: 'n1', name: 'worker-1', clusterId: 'c1' };
const app = { kind: 'application' as const, id: 'a1', name: 'shop', clusterId: 'c1' };
const T = Date.parse('2026-12-30T10:00:00.000Z');
const line = (second: number, text: string, more: Partial<LogLine> = {}): LogLine => ({
  ns: `${BigInt(T + second * 1_000) * 1_000_000n}`,
  at: new Date(T + second * 1_000).toISOString(),
  firstAt: new Date(T + second * 1_000).toISOString(),
  level: 'info',
  text,
  times: 1,
  source: app,
  part: null,
  fields: null,
  ...more,
});
const event = (second: number, more: Partial<LogEvent> = {}): LogEvent => ({
  id: `e${second}`,
  kind: 'problem',
  at: new Date(T + second * 1_000).toISOString(),
  title: 'It stopped',
  short: 'Stopped',
  severity: 'critical',
  source: app,
  ...more,
});
const address = (query: Record<string, string>) => ({ get: (name: string) => query[name] ?? null });

describe('lines that arrive', () => {
  it('go on top, and the same line again only counts', () => {
    const shown = [line(2, 'b'), line(1, 'a')];
    const now = withNew(shown, [line(9, 'c'), line(5, 'a')]);
    expect(now.map((l) => [l.text, l.times])).toEqual([
      ['c', 1],
      ['a', 2],
      ['b', 1],
    ]);
    expect(now[1].firstAt).toBe(shown[1].firstAt);
  });

  it('are not counted twice when older ones are read again below', () => {
    const shown = withNew([line(1, 'a')], [line(5, 'a')]);
    expect(withOlder(shown, [line(1, 'a'), line(0, 'b')]).map((l) => l.text)).toEqual(['a', 'b']);
    expect(withOlder(shown, [line(-900, 'a')])).toHaveSize(2);
  });

  it('are a new line again after ten minutes', () => {
    expect(withNew([line(0, 'tick')], [line(700, 'tick')])).toHaveSize(2);
  });

  it('tell two orders apart, and not two ports of a server', () => {
    expect(withNew([line(1, 'Order 4001 paid')], [line(2, 'Order 4002 paid')])).toHaveSize(2);
    const ssh = { source: server };
    expect(
      withNew([line(1, 'refused port 4001', ssh)], [line(2, 'refused port 4002', ssh)]),
    ).toHaveSize(1);
  });
});

describe('rowsOf', () => {
  it('puts what happened between the lines, newest first', () => {
    const rows = rowsOf([line(9, 'after'), line(1, 'before')], [event(5)], false);
    expect(rows.map((r) => r.kind)).toEqual(['line', 'event', 'line']);
  });

  it('keeps back what happened before the last line that was read, while there are more', () => {
    const [lines, events] = [[line(9, 'x'), line(5, 'y')], [event(1)]];
    expect(rowsOf(lines, events, true)).toHaveSize(2);
    expect(rowsOf(lines, events, false)).toHaveSize(3);
  });
});

describe('pickedScope', () => {
  it('is what the page is about until something is picked, and nothing once all is unpicked', () => {
    const scope = { clusterId: 'c1' };
    expect(pickedScope(scope, null)).toBe(scope);
    expect(pickedScope(scope, new Set())).toBeNull();
    expect(pickedScope(scope, new Set(['application/a1', 'server/n1', 'flui/']))).toEqual({
      clusterId: 'c1',
      applications: ['a1'],
      servers: ['n1'],
      flui: true,
    });
  });
});

describe('askedIn', () => {
  it('reads what an address asks for, and ignores what it does not know', () => {
    expect(
      askedIn(address({ level: 'error', source: 'server/n1', range: '7d', search: 'x' })),
    ).toEqual({ span: null, range: '7d', floor: 'error', search: 'x', source: 'server/n1' });
    expect(askedIn(address({ level: 'loud', source: 'moon/1', range: '9y' }))).toEqual({
      span: null,
      range: '1h',
      floor: 'all',
      search: '',
      source: null,
    });
  });

  it('takes a stretch of time by both names, and only when it goes forward', () => {
    const [from, to] = ['2026-12-30T10:00:00Z', '2026-12-30T11:00:00Z'];
    expect(askedIn(address({ start: from, end: to })).span).toEqual({ from, to });
    expect(askedIn(address({ from: to, to: from })).span).toBeNull();
    expect(askedIn(address({ from })).span).toBeNull();
  });
});

describe('where an event leads', () => {
  it('goes to who signed in, around that moment', () => {
    const way = eventWay(event(0, { cause: 'server_attempts', source: server }));
    expect(way?.link).toBe('/logs/sign-ins/c1/worker-1');
    expect(Date.parse(way!.query!['from'])).toBe(T - 15 * 60_000);
  });

  it('goes nowhere from the server of somebody else, or from an end', () => {
    expect(eventWay(event(0, { source: null }))).toBeNull();
    expect(eventWay(event(0, { kind: 'solved' }))).toBeNull();
  });
});

describe('sourceGroups', () => {
  it('has who wrote errors first, and the silent apart', () => {
    const count = (id: string, errors: number, wrote: boolean) => ({
      ...app,
      id,
      name: id,
      errors,
      warnings: 0,
      others: 0,
      wrote,
    });
    const [group, ...more] = sourceGroups([
      count('a', 0, true),
      count('b', 2, true),
      count('c', 0, false),
    ]);
    expect(more).toEqual([]);
    expect(group.items.map((s) => s.name)).toEqual(['b', 'a']);
    expect(group.quiet.map((s) => s.name)).toEqual(['c']);
  });
});
