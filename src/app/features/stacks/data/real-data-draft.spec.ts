import { HttpErrorResponse } from '@angular/common/http';
import { testChoice, testRealPlan, testStop } from '../testing/copy-fixture';
import type { OriginChoice } from './data-origin';
import type { RealDataPlan } from './real-data';
import { RealDataChoices, RealDataDraft, toSay } from './real-data-draft';

const BACKUP = {
  artifactId: 'b1',
  takenAt: '2026-12-20T03:00:00.123Z',
  storedBytes: 1024,
  moments: true,
};
const db = (over: Partial<OriginChoice> = {}): OriginChoice =>
  testChoice({ origins: ['live', 'backup'], backups: [BACKUP], moments: true, ...over });
const events = testChoice({ component: 'events', engine: 'nats', confirm: 'messages' });

describe('what is said before the data of the original is copied', () => {
  const asPlan = (found: RealDataPlan) => found;
  let draft: RealDataDraft;
  let asked: RealDataChoices[];
  const answer = (plan: RealDataPlan) =>
    draft.plan(async (choices) => {
      asked.push(choices);
      return plan;
    }, asPlan);
  const sayAll = (plan: RealDataPlan) => {
    draft.typed.set('Shop');
    toSay(plan).forEach(({ id }) => draft.say(id, true));
  };

  beforeEach(() => {
    draft = new RealDataDraft();
    asked = [];
  });

  it('names only what a person chose, so the rest is left to Flui', async () => {
    draft.choose({ component: 'db', use: 'copy', from: 'backup' });
    await answer(testRealPlan());
    expect(asked).toEqual([{ databases: [{ component: 'db', use: 'copy', from: 'backup' }] }]);
  });

  it('confirms the backup and the moment as they were shown, to the last digit', () => {
    const at = '2026-12-20T10:00:00.456Z';
    const plan = testRealPlan({
      choices: [db({ from: 'backup', artifactId: 'b1', at }), { ...events, use: 'empty' }],
    });
    sayAll(plan);
    expect(draft.confirmation(plan)?.databases).toEqual([
      { component: 'db', use: 'copy', from: 'backup', artifactId: 'b1', at },
      { component: 'events', use: 'empty' },
    ]);
  });

  it('confirms a new backup as one, with neither a backup nor a moment', () => {
    const plan = testRealPlan({ choices: [db({ from: 'backup', fresh: true, artifactId: '' })] });
    sayAll(plan);
    expect(draft.confirmation(plan)?.databases).toEqual([
      { component: 'db', use: 'copy', from: 'backup', fresh: true },
    ]);
  });

  it('leaves everything to Flui again when the copy goes to another cluster', async () => {
    draft.choose({ component: 'db', use: 'copy' });
    await answer(testRealPlan());
    draft.moved();
    await answer(testRealPlan());
    expect(asked[1]).toEqual({});
  });

  it('asks for messages again once anything is chosen anew, and never remembers it', () => {
    const plan = testRealPlan({ choices: [events] });
    sayAll(plan);
    expect(draft.confirmation(plan)?.databases).toEqual([
      { component: 'events', use: 'copy', confirm: 'messages' },
    ]);
    draft.choose({ component: 'events', use: 'copy' });
    expect(draft.confirmation(plan)).toBeNull();
    sayAll(plan);
    draft.forget();
    expect(draft.confirmation(plan)).toBeNull();
  });

  it('asks apart for a backup nobody can tell the size of, and again for another one', () => {
    const of = (artifactId: string) =>
      testRealPlan({
        choices: [db({ from: 'backup', artifactId })],
        uncheckedBackups: ['db'],
      });
    draft.typed.set('Shop');
    expect(draft.confirmation(of('b1'))).toBeNull();
    sayAll(of('b1'));
    expect(draft.confirmation(of('b1'))?.uncheckedBackups).toBeTrue();
    expect(draft.confirmation(of('b2'))).toBeNull();
  });

  describe('whether the original stops for it', () => {
    const files = testChoice({ component: 'files', engine: 'files', confirm: 'approximate' });
    const planOf = (stop = testStop()) => testRealPlan({ choices: [files], stop });

    it('is off until a person asks, and then goes with the minutes they were shown', () => {
      sayAll(planOf());
      expect(draft.confirmation(planOf())).not.toBeNull();
      expect('stopOriginal' in draft.confirmation(planOf())!).toBeFalse();
      expect(draft.confirmation(planOf())!.databases![0].confirm).toBe('approximate');
      draft.setStop(planOf(), true);
      expect(draft.confirmation(planOf())!.stopOriginal).toBe(4);
    });

    it('leaves nothing approximate to say, and everything else as it was', () => {
      const plan = testRealPlan({ choices: [files, events], stop: testStop() });
      draft.setStop(plan, true);
      expect(toSay(plan, true).map((s) => s.kind)).toEqual(['messages']);
      sayAll(plan);
      expect(draft.confirmation(plan)!.databases).toEqual([
        { component: 'files', use: 'copy' },
        { component: 'events', use: 'copy', confirm: 'messages' },
      ]);
    });

    for (const [what, stop] of [
      ['takes longer', testStop({ minutes: 6 })],
      ['stops something else', testStop({ applications: ['web', 'api', 'jobs'] })],
      ['is no longer possible', testStop({ possible: false, reason: 'No files.' })],
    ] as const) {
      it(`goes back to off when it ${what} in another plan`, async () => {
        await answer(planOf());
        draft.setStop(planOf(), true);
        await answer(planOf());
        expect(draft.stops(planOf())).toBeTrue();
        await answer(planOf(stop));
        expect(draft.stops(planOf(stop))).toBeFalse();
        expect(draft.stopTakenBack()).toBeTrue();
        await answer(planOf());
        expect(draft.stops(planOf())).toBeFalse();
      });
    }

    it('is asked again after another choice, a refusal and another cluster', () => {
      const again: (() => void)[] = [
        () => draft.choose({ component: 'files', use: 'copy' }),
        () => draft.forget(),
        () => draft.moved(),
      ];
      for (const act of again) {
        draft.setStop(planOf(), true);
        act();
        expect(draft.stops(planOf())).toBeFalse();
      }
    });
  });

  describe('files that are copied only with the original stopped', () => {
    const web = (use: 'copy' | 'empty') => testChoice({ component: 'web', onlyStopped: true, use });
    const planOf = (use: 'copy' | 'empty', stop = testStop()) =>
      testRealPlan({ choices: [testChoice(), web(use)], stop });

    it('stop it as long as they are copied, with the minutes that were shown', async () => {
      await answer(planOf('empty'));
      expect(draft.stops(planOf('empty'))).toBeFalse();
      draft.choose({ component: 'web', use: 'copy' });
      await answer(planOf('copy'));
      expect(draft.stops(planOf('copy'))).toBeTrue();
      sayAll(planOf('copy'));
      expect(draft.confirmation(planOf('copy'))).toEqual({
        confirm: 'Shop',
        databases: [
          { component: 'db', use: 'copy' },
          { component: 'web', use: 'copy' },
        ],
        stopOriginal: 4,
      });
      draft.choose({ component: 'web', use: 'empty' });
      await answer(planOf('empty'));
      expect(draft.stops(planOf('empty'))).toBeFalse();
    });

    it('start empty once the original is left running', async () => {
      draft.choose({ component: 'web', use: 'copy' });
      await answer(planOf('copy'));
      draft.setStop(planOf('copy'), false);
      await answer(planOf('empty'));
      expect(asked.at(-1)).toEqual({ databases: [{ component: 'web', use: 'empty' }] });
      expect(draft.stops(planOf('empty'))).toBeFalse();
      expect(draft.stopTakenBack()).toBeFalse();
    });

    it('have the name typed again under a stop nobody saw before', async () => {
      draft.typed.set('Shop');
      draft.choose({ component: 'web', use: 'copy' });
      await answer(planOf('copy'));
      expect(draft.confirmation(planOf('copy'))).toBeNull();
      draft.typed.set('Shop');
      await answer(planOf('copy'));
      expect(draft.confirmation(planOf('copy'))).not.toBeNull();
      const longer = planOf('copy', testStop({ minutes: 6 }));
      await answer(longer);
      expect(draft.confirmation(longer)).toBeNull();
    });

    it('cannot be asked for when it cannot be stopped', () => {
      const plan = planOf('copy', testStop({ possible: false, reason: 'Too long.' }));
      sayAll(plan);
      expect(draft.confirmation(plan)).toBeNull();
    });
  });

  it('takes back a choice Flui refuses, and keeps one that was only not answered', async () => {
    const fail = (status: number) =>
      draft
        .plan(() => Promise.reject(new HttpErrorResponse({ status })), asPlan)
        .catch(() => undefined);
    draft.choose({ component: 'db', use: 'empty' });
    await answer(testRealPlan());
    draft.choose({ component: 'db', use: 'copy', from: 'backup', at: '2020-01-01T00:00:00Z' });
    await fail(503);
    await answer(testRealPlan());
    expect(asked[1].databases![0].from).toBe('backup');
    draft.choose({ component: 'db', use: 'copy', from: 'backup', at: '2019-01-01T00:00:00Z' });
    await fail(400);
    await answer(testRealPlan());
    expect(asked[2].databases![0].at).toBe('2020-01-01T00:00:00Z');
  });

  it('goes back to what was answered, not to what was chosen meanwhile, when a later choice is refused', async () => {
    const files = { component: 'files', use: 'empty' } as const;
    const backup = { component: 'db', use: 'copy', from: 'backup' } as const;
    let first!: (plan: RealDataPlan) => void;
    let second!: (error: unknown) => void;
    draft.choose(files);
    const one = draft.plan(() => new Promise<RealDataPlan>((done) => (first = done)), asPlan);
    draft.choose(backup);
    const two = draft.plan(() => new Promise<RealDataPlan>((_, no) => (second = no)), asPlan);
    first(testRealPlan());
    await one;
    second(new HttpErrorResponse({ status: 400 }));
    await two.catch(() => undefined);
    await answer(testRealPlan());
    expect(asked.at(-1)).toEqual({ databases: [files] });
  });

  it('keeps nothing of an answer that was for another cluster', async () => {
    let late!: (plan: RealDataPlan) => void;
    draft.choose({ component: 'files', use: 'empty' });
    const before = draft.plan(() => new Promise<RealDataPlan>((done) => (late = done)), asPlan);
    draft.moved();
    late(testRealPlan());
    await before;
    draft.choose({ component: 'db', use: 'copy', from: 'backup' });
    const refused = async () => {
      throw new HttpErrorResponse({ status: 400 });
    };
    await draft.plan(refused, asPlan).catch(() => undefined);
    await answer(testRealPlan());
    expect(asked.at(-1)).toEqual({});
  });
});
