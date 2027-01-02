import { AppGroupView } from '../../features/model/application.models';
import { NodeNow } from '../../features/model/installation-now.models';
import { Problem } from '../../features/model/problem.models';
import { NeedsYouItem } from '../../features/service/fleet.service';
import { Slowness, appNow, headlineOf, listLink, serverLink, troublesOf } from './condition';

const slow: Slowness = { seconds: 1.8, usual: { low: 0.1, high: 0.2 } as Slowness['usual'] };

const group = (name: string, status: string): AppGroupView =>
  ({
    id: name,
    name,
    status,
    clusterId: 'c1',
    components: [{ id: `${name}-1` }],
  }) as unknown as AppGroupView;

const now = (name: string, status: string, late = false) =>
  appNow(group(name, status), new Map(late ? [[`${name}-1`, slow]] : []));

const node = (name: string, memoryPercent: number): NodeNow =>
  ({ clusterId: 'c1', node: name, memoryPercent }) as NodeNow;

const need = (over: Partial<NeedsYouItem>): NeedsYouItem =>
  ({ id: 'n', kind: 'x', level: 'warning', title: 'Set up GitHub.', ...over }) as NeedsYouItem;

const problem = (over: Partial<Problem>): Problem =>
  ({
    id: 'p1',
    subjectKind: 'application',
    subjectId: 'web-1',
    subjectName: 'web',
    cause: 'no_room',
    title: 'web is waiting for a server with room',
    short: 'Waiting for a server with room',
    severity: 'critical',
    endedAt: null,
    ...over,
  }) as Problem;

describe('how everything is', () => {
  it('calls slow only an application that otherwise runs', () => {
    expect(now('api', 'running', true).condition).toBe('slow');
    expect(now('api', 'failed', true).condition).toBe('down');
    expect(now('api', 'running').condition).toBe('well');
    expect(now('api', 'deploying').condition).toBe('moving');
  });

  it('puts what is down before what is slow, and applications before the rest', () => {
    const troubles = troublesOf(
      [now('a', 'running', true), now('b', 'failed'), now('c', 'running'), now('d', 'stopped')],
      [node('worker-1', 97), node('worker-2', 40)],
      [need({}), need({ id: 'i', level: 'info' } as Partial<NeedsYouItem>)],
    );
    expect(troubles.map((t) => t.says)).toEqual([
      'b is down.',
      'a is slow.',
      'worker-1 is almost full.',
      'Set up GitHub.',
    ]);
    expect(troubles[0].question).toBe('Why is b down?');
  });

  it('says one thing, then how much more there is', () => {
    const [down, late] = troublesOf([now('a', 'running', true), now('b', 'failed')], [], []);
    const other = troublesOf([], [], [need({})]);
    expect(headlineOf([], 1)).toEqual({ first: 'Everything is fine.', rest: '1 app is running.' });
    expect(headlineOf([down], 3).rest).toBe('Everything else is fine.');
    expect(headlineOf([down, late], 3).rest).toBe('One more thing needs a look.');
    expect(headlineOf([down], 3, 'partly').rest).toBe('Flui cannot see the rest.');
    expect(headlineOf([], 0, 'apps')).toEqual({
      first: 'Your apps are fine.',
      rest: 'None is running now.',
    });
    expect(down.act).toBe('See the problem');
    expect(late.act).toBe('See the chart');
    expect(other[0].act).toBe('Take a look');
  });

  it('says why, when Flui knows', () => {
    const app = appNow(group('web', 'degraded'), new Map(), [problem({})]);
    expect(app.word).toBe('Waiting for a server with room');
    const [trouble] = troublesOf([app], [], []);
    expect(trouble.says).toBe('web is waiting for a server with room.');
    expect(trouble.question).toBe('web is waiting for a server with room. What should I do?');
    expect(trouble.link).toBe('/apps/applications/web-1/problems');
  });

  it('does not blame what an app survives, nor what is over, nor another app', () => {
    for (const other of [
      problem({ cause: 'memory_high', severity: 'warning' }),
      problem({ endedAt: '2026-12-29T10:00:00Z' }),
      problem({ subjectId: 'api-1' }),
    ]) {
      const app = appNow(group('web', 'degraded'), new Map(), [other]);
      expect(app.word).toBe('Struggling');
      expect(app.problem).toBeNull();
    }
  });

  it('calls a running app unwell only for something grave', () => {
    const grave = problem({ cause: 'errors', short: 'Answers with errors' });
    expect(appNow(group('web', 'running'), new Map(), [grave]).condition).toBe('unwell');
    const light = problem({ cause: 'errors', severity: 'warning' });
    expect(appNow(group('web', 'running'), new Map(), [light]).condition).toBe('well');
    expect(appNow(group('web', 'stopped'), new Map(), [grave]).problem).toBeNull();
  });

  it('does not call well an app whose setup stopped short', () => {
    const app = appNow({ ...group('chat', 'running'), setupUnfinished: true }, new Map());
    expect(app.condition).toBe('unwell');
    expect(app.word).toBe('Setup not finished');
    const [trouble] = troublesOf([app], [], []);
    expect(trouble.says).toBe('The setup of chat is not finished.');
    expect(trouble.link).toBe('/apps/applications/chat-1');
    const down = appNow({ ...group('chat', 'failed'), setupUnfinished: true }, new Map());
    expect(down.word).toBe('Down');
  });

  it('gives an app that was just created a moment', () => {
    const at = Date.parse('2026-12-29T10:00:00Z');
    const made = { ...group('web', 'degraded'), createdAt: '2026-12-29T09:59:00Z' };
    const early = appNow(made, new Map(), [], at);
    expect([early.condition, early.word]).toEqual(['moving', 'Starting']);
    expect(troublesOf([early], [], [])).toEqual([]);
    expect(appNow(made, new Map(), [], at + 600_000).condition).toBe('unwell');
    expect(appNow(made, new Map(), [problem({})], at).condition).toBe('unwell');
  });

  it('says of a stack what is wrong with one of its parts, as young as the newest of them', () => {
    const at = Date.parse('2026-12-29T10:00:00Z');
    const made = (...createdAt: string[]) =>
      ({
        ...group('shop', 'degraded'),
        stackId: 's1',
        createdAt: '2026-12-29T09:59:00Z',
        components: createdAt.map((born, n) => ({ id: `web-${n}`, name: 'web', createdAt: born })),
      }) as unknown as AppGroupView;
    const old = '2026-12-01T09:00:00Z';
    const app = appNow(made(old, old), new Map(), [problem({})], at);
    expect([app.word, listLink(app)]).toEqual([
      'Waiting for a server with room',
      '/apps/stacks/s1',
    ]);
    expect(appNow(made(old, old), new Map(), [], at).condition).toBe('unwell');
    expect(appNow(made(old, '2026-12-29T09:58:00Z'), new Map(), [], at).condition).toBe('moving');
  });

  it('knows the wait for room also without a diagnosis', () => {
    const [trouble] = troublesOf([now('web', 'waiting_for_room')], [], []);
    expect(trouble.says).toBe('web is waiting for a server with room.');
  });

  it('says once what is wrong with a server', () => {
    const full = problem({
      subjectKind: 'server',
      subjectId: null,
      subjectName: 'worker-1',
      clusterId: 'c1',
      cause: 'server_memory',
      title: 'worker-1 is almost out of memory',
    });
    const troubles = troublesOf([], [node('worker-1', 97)], [], [full]);
    expect(troubles.map((t) => [t.says, t.link])).toEqual([
      ['worker-1 is almost out of memory.', '/monitor/servers/c1/worker-1/problems'],
    ]);
  });

  it('keeps the name of a server whole in its address', () => {
    expect(serverLink({ clusterId: 'c1', node: 'a/b' })).toBe('/monitor/servers/c1/a%2Fb');
  });
});
