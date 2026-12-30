import {
  isMoving,
  lifetimes,
  newEnds,
  sleepText,
  stateView,
  timeLeft,
  versionText,
} from './instance-view';

const NOW = Date.parse('2026-12-27T10:00:00Z');
const after = (hours: number) => new Date(NOW + hours * 3_600_000).toISOString();

describe('a temporary instance in words', () => {
  it('never says there is more time than there is', () => {
    expect(timeLeft(after(0.99), NOW)).toBe('in 59 minutes');
    expect(timeLeft(after(47.9), NOW)).toBe('in 47 hours');
    expect(timeLeft(after(71), NOW)).toBe('in 2 days');
    expect(timeLeft(after(-1), NOW)).toBe('any moment now');
  });

  it('says that it waits for a server, only while it is prepared', () => {
    expect(stateView({ state: 'preparing', waitingForRoom: true }).label).toBe(
      'Waiting for a server',
    );
    expect(stateView({ state: 'removing', waitingForRoom: true }).label).toBe('Being removed');
  });

  it('tells one that wakes up from one that is new', () => {
    const asleep = { since: after(-5), by: 'idle', stopped: true } as const;
    const label = (state: 'asleep' | 'preparing', over = {}) =>
      stateView({ state, waitingForRoom: false, asleep: { ...asleep, ...over } }).label;
    expect(label('preparing')).toBe('Waking up');
    expect(label('asleep')).toBe('Asleep');
    expect(label('asleep', { stopped: false })).toBe('Falling asleep');
    expect(isMoving({ state: 'asleep', asleep })).toBeFalse();
    expect(isMoving({ state: 'asleep', asleep: { ...asleep, stopped: false } })).toBeTrue();
  });

  it('says when it falls asleep only where it does', () => {
    const fallsAsleepAt = new Date(Date.now() + 5.5 * 3_600_000).toISOString();
    expect(sleepText({ state: 'ready', fallsAsleepAt })).toBe(
      'Falls asleep in 5 hours if nobody visits it',
    );
    expect(sleepText({ state: 'ready', fallsAsleepAt: null })).toBe('');
    expect(sleepText({ state: 'ready' })).toBe('');
  });

  it('offers the lengths the limits allow', () => {
    expect(lifetimes(100)).toEqual([4, 24, 72, 100]);
    expect(lifetimes(4)).toEqual([4]);
  });

  it('extends no further than the API allows', () => {
    const ends = newEnds({ expiresAt: after(10), latestExpiry: after(40) }, NOW);
    expect(ends.map((e) => e.expiresAt)).toEqual([after(34), after(40)]);
    expect(newEnds({ expiresAt: after(40), latestExpiry: after(40) }, NOW)).toEqual([]);
    expect(newEnds({ expiresAt: after(10), latestExpiry: null }, NOW)).toEqual([]);
  });

  it('names a version shortly', () => {
    expect(versionText('pull_request', '42')).toBe('Pull request #42');
    expect(versionText('artifact', `sha256:${'a'.repeat(64)}`)).toBe('Image sha256:aaaaaaaaaaaa…');
    expect(versionText('current', 'sha256:aa')).toBe('What it runs now');
  });
});
