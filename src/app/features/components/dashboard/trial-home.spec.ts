import { SandboxTrialView } from '../../../core/services/sandbox.service';
import { starterPitch, startersOf, trialMeter } from './trial-home';

const trial = (over: Partial<SandboxTrialView>): SandboxTrialView => ({
  state: 'active',
  cohort: 'standard',
  days: 30,
  startedAt: '2026-12-01T10:00:00Z',
  endsAt: '2026-12-31T10:00:00Z',
  daysLeft: 25,
  graceEndsAt: null,
  ...over,
});

describe('trial home', () => {
  it('reads the trial as days left and the share gone', () => {
    expect(trialMeter(trial({}))).toEqual({
      value: '25 days left',
      caption: 'Ends 31 Dec',
      percent: (5 / 30) * 100,
      warning: false,
    });
  });

  it('raises its voice in the last week', () => {
    expect(trialMeter(trial({ daysLeft: 1 }))).toEqual(
      jasmine.objectContaining({ value: '1 day left', warning: true }),
    );
  });

  it('says a trial that has not started starts at the first deploy', () => {
    expect(
      trialMeter(trial({ state: 'waiting', startedAt: null, endsAt: null, days: 90 })),
    ).toEqual({
      value: '90 days',
      caption: 'Starts at your first deploy',
      percent: null,
      warning: false,
    });
  });

  it('says an ended trial has ended', () => {
    expect(trialMeter(trial({ state: 'ended', daysLeft: 0 }))).toEqual(
      jasmine.objectContaining({ value: 'Ended', percent: 100 }),
    );
    expect(trialMeter(null)).toBeNull();
  });

  it('offers the starters the catalog has and the trial allows', () => {
    const catalog = [
      { slug: 'code-server' },
      { slug: 'umami' },
      { slug: 'kafka' },
      { slug: 'uptime-kuma' },
      { slug: 'flui-demo-activity' },
    ];
    expect(startersOf(catalog, ['umami']).map((e) => e.slug)).toEqual([
      'flui-demo-activity',
      'code-server',
    ]);
    expect(startersOf([], [])).toEqual([]);
  });

  it('says what a starter shows in its own words, and falls back to the catalog', () => {
    expect(starterPitch({ slug: 'umami', description: 'From the catalog' })).toContain(
      'PostgreSQL',
    );
    expect(starterPitch({ slug: 'pocketbase', description: 'From the catalog' })).toBe(
      'From the catalog',
    );
    expect(starterPitch({ slug: 'pocketbase' })).toBe('');
  });
});
