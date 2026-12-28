import {
  Point,
  isSlow,
  lately,
  sayAgo,
  sayDuration,
  sayPercent,
  timesUsual,
  usualOf,
} from './usual';

const NOW = Date.UTC(2027, 0, 5, 12);
const MINUTE = 60_000;
const day = (value: (ago: number) => number | null): Point[] =>
  Array.from({ length: 288 }, (_, i) => {
    const ago = (287 - i) * 5;
    return { at: NOW - ago * MINUTE, value: value(ago) };
  });

describe('what is usual', () => {
  it('leaves the last hour and a half out, so a slowdown does not become usual', () => {
    const points = day((ago) => (ago <= 90 ? 1.8 : 0.146));
    const usual = usualOf(points, NOW)!;
    expect(usual).toEqual({ low: 0.146, high: 0.146, middle: 0.146 });
    expect(isSlow(1.8, usual)).toBeTrue();
    expect(timesUsual(1.8, usual)).toBe(12);
  });

  it('says nothing is usual before there is enough to compare with', () => {
    const points = day((ago) => (ago > 1_390 ? 0.1 : null));
    expect(usualOf(points, NOW)).toBeNull();
    expect(isSlow(9, null)).toBeFalse();
  });

  it('does not call slow what nobody would notice, or what is always so', () => {
    expect(isSlow(0.3, { low: 0.01, high: 0.02, middle: 0.01 })).toBeFalse();
    expect(isSlow(2, { low: 1, high: 1.9, middle: 1.5 })).toBeFalse();
  });

  it('shows the last three hours of a day', () => {
    expect(
      lately(
        day(() => 1),
        NOW,
      ).length,
    ).toBe(37);
  });

  it('reads as a person says it', () => {
    expect([0.0004, 0.146, 0.9996, 1.84, 12.3].map(sayDuration)).toEqual([
      '0 ms',
      '146 ms',
      '1.0 s',
      '1.8 s',
      '12 s',
    ]);
    expect([0, 0.24, 71.4].map(sayPercent)).toEqual(['0%', '0.2%', '71%']);
    expect([2, 40, 180].map((m) => sayAgo(NOW - m * MINUTE, NOW))).toEqual([
      'now',
      '40 min ago',
      '3 h ago',
    ]);
  });
});
