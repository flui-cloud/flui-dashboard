import {
  addSample,
  chartOf,
  distance,
  goodFor,
  readLive,
  readPast,
  spots,
} from './network-speed.logic';
import { LiveSample } from './network-speed.models';

const at = (second: number) => new Date(Date.UTC(2026, 11, 30, 20, 0, second)).toISOString();
const sample = (second: number, ms: number | null): LiveSample => ({
  link: 'a_b',
  at: at(second),
  ms,
});

describe('the reading of a link', () => {
  it('keeps the last minute', () => {
    const kept = [0, 30, 59].reduce<LiveSample[]>((all, s) => addSample(all, sample(s, 4)), []);
    expect(addSample(kept, sample(75, 4)).map((s) => s.at)).toEqual([at(30), at(59), at(75)]);
  });

  it('is not moved by one slow answer, and counts the lost ones', () => {
    const read = readLive([sample(0, 4), sample(2, null), sample(4, 40), sample(6, 5)])!;
    expect(read.ms).toBe(5);
    expect(read.changesBy).toBe(18);
    expect(read.lost).toBe(25);
  });

  it('falls back to the last quarter of an hour', () => {
    const past = { link: 'a_b', at: at(0), spread: 0.4, sent: 5, lost: 1 };
    expect(
      readPast([
        { ...past, ms: 9 },
        { ...past, ms: 4 },
      ]),
    ).toEqual({
      ms: 4,
      changesBy: 0.2,
      lost: 20,
    });
    expect(readPast([])).toBeNull();
    expect(readLive([])).toBeNull();
  });
});

describe('what a distance is good for', () => {
  const availability = (ms: number) => goodFor(ms)[1].says.label;

  it('changes at ten and at forty milliseconds', () => {
    expect([4, 25, 90].map(availability)).toEqual(['Yes', 'Yes, saves are slower', 'Too far']);
    expect([4, 25, 90].map((ms) => distance(ms).label)).toEqual([
      'Very close',
      'Close',
      'Far apart',
    ]);
    expect(distance(null).label).toBe('No answer');
  });
});

describe('the chart', () => {
  it('leaves a gap where an answer was lost', () => {
    const chart = chartOf(
      [sample(0, 4), sample(2, 5), sample(4, null), sample(6, 4), sample(8, 6)],
      Date.parse(at(0)),
      Date.parse(at(8)),
    )!;
    expect(chart.lines).toHaveSize(2);
    expect([chart.best, chart.worst]).toEqual([4, 6]);
  });

  it('is not drawn from a single answer', () => {
    expect(chartOf([sample(0, 4)], 0, 1)).toBeNull();
  });
});

describe('the map', () => {
  it('keeps every place inside, and apart', () => {
    for (let n = 1; n <= 6; n++) {
      const all = spots(n);
      expect(all).toHaveSize(n);
      expect(new Set(all.map((s) => `${s.x.toFixed(1)} ${s.y.toFixed(1)}`)).size).toBe(n);
      expect(all.every((s) => s.x > 10 && s.x < 90 && s.y > 10 && s.y < 90)).toBeTrue();
    }
  });
});
