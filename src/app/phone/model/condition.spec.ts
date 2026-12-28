import { AppGroupView } from '../../features/model/application.models';
import { NodeNow } from '../../features/model/installation-now.models';
import { NeedsYouItem } from '../../features/service/fleet.service';
import { Slowness, appNow, headlineOf, serverLink, troublesOf } from './condition';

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
    expect(headlineOf([down], 3).act).toBe('See what happened');
    expect(headlineOf(other, 3).act).toBe('Take a look');
  });

  it('keeps the name of a server whole in its address', () => {
    expect(serverLink({ clusterId: 'c1', node: 'a/b' })).toBe('/monitor/servers/c1/a%2Fb');
  });
});
