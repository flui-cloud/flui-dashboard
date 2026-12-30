import { ComponentFixture, TestBed } from '@angular/core/testing';
import type { OriginChoice } from '../data/data-origin';
import type { RealDataPlan } from '../data/real-data';
import { RealDataDraft } from '../data/real-data-draft';
import { testChoice, testRealPlan, testStop } from '../testing/copy-fixture';
import { inView } from '../testing/in-view';
import { RealDataPlanView } from './real-data-plan';

describe('what would be copied of the original', () => {
  let fixture: ComponentFixture<RealDataPlanView>;
  const choose = jasmine.createSpy('choose');
  const element = () => fixture.nativeElement as HTMLElement;
  const byId = <T extends HTMLElement = HTMLElement>(id: string) =>
    element().querySelector<T>(`[data-testid="${id}"]`);
  const options = (id: string) =>
    [...byId<HTMLSelectElement>(id)!.options].map((o) => o.textContent!.trim());
  const backups = [
    { artifactId: 'b2', takenAt: '2026-12-21T03:00:00Z', storedBytes: 2048, moments: false },
    { artifactId: 'b1', takenAt: '2026-12-20T03:00:00Z', storedBytes: null, moments: true },
  ];

  function render(first: Partial<OriginChoice>, over: Partial<RealDataPlan> = {}): void {
    const { choices, ...plan } = testRealPlan(over);
    choose.calls.reset();
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [{ provide: RealDataDraft, useValue: { choose, stops: () => false } }],
    });
    fixture = TestBed.createComponent(RealDataPlanView);
    fixture.componentRef.setInput('plan', {
      ...plan,
      choices: [{ ...choices[0], ...first }, ...choices.slice(1)],
    });
    fixture.detectChanges();
  }
  const pick = (id: string, value: string) => {
    const select = byId<HTMLSelectElement>(id)!;
    select.value = value;
    select.dispatchEvent(new Event('change'));
  };
  const filled = (dataAt: string): Partial<RealDataPlan> => ({
    databases: [
      {
        ...testRealPlan().databases[0],
        backup: { artifactId: 'b1', takenAt: '2026-12-20T03:00:00Z', dataAt },
      },
    ],
  });

  it('says nothing of backups where there can be none', () => {
    render({});
    expect(options('data-choice')).toEqual(['Copied', 'Starts empty']);
    expect(byId('data-moment-of')).toBeNull();
    expect(byId('data-backup')).toBeNull();
    expect(byId('no-backup')).toBeNull();
  });

  it('names messages and secrets for what they are', () => {
    render({ component: 'events', confirm: 'messages', use: 'empty' });
    expect(options('data-choice')).toEqual(['With its messages', 'Without its messages']);
  });

  it('still shows what a newer API asks to have confirmed', () => {
    const confirm = 'something-new' as OriginChoice['confirm'];
    render({ component: 'web', confirm, use: 'empty' });
    expect(options('data-choice')).toEqual(['Copied', 'Starts empty']);
  });

  it('offers a backup only where there is one, and a new one where Flui can load it', () => {
    render({ origins: ['live', 'backup'] });
    expect(options('data-choice')).toEqual([
      'Copied as it is now',
      'Copied from a new backup',
      'Starts empty',
    ]);
    pick('data-choice', 'fresh');
    expect(choose.calls.mostRecent().args[0]).toEqual({
      component: 'db',
      use: 'copy',
      from: 'backup',
      fresh: true,
    });
  });

  it('asks for neither a backup nor a moment when a new one is taken', () => {
    render({ origins: ['live', 'backup'], backups, moments: true, from: 'backup', fresh: true });
    expect(byId<HTMLSelectElement>('data-choice')!.value).toBe('fresh');
    expect(byId('data-backup')).toBeNull();
    expect(byId('data-moment')).toBeNull();
    expect(byId('data-moment-of')).toBeNull();
  });

  it('never offers what is there now on another cluster', () => {
    const { choices } = testRealPlan();
    render(
      { origins: ['backup'], backups, from: 'backup', artifactId: 'b1' },
      {
        ...filled('2026-12-20T03:00:00Z'),
        choices: [choices[0], { ...choices[1], origins: [], uses: ['empty'] }],
      },
    );
    expect(options('data-choice')).toEqual([
      'Copied from a backup',
      'Copied from a new backup',
      'Starts empty',
    ]);
    expect(element().querySelectorAll('[data-testid="data-choice"]')).toHaveSize(1);
  });

  describe('files Flui does not recognise', () => {
    const FILES = { component: 'web', engine: 'unrecognised', onlyStopped: true } as const;
    const not = (reason: string) => testStop({ possible: false, reason });
    const db = testChoice();

    it('says beside the choice that the original stops for them', () => {
      render({ ...FILES, use: 'empty' }, { stop: testStop() });
      expect(options('data-choice')).toEqual(['Copied, original stopped', 'Starts empty']);
      expect(element().textContent).toContain('Files Flui does not recognise');
      expect(element().textContent).not.toContain('unrecognised');
    });

    it('offers them whatever is copied now, as long as Flui says that they can be', () => {
      const past = testChoice({ from: 'backup', artifactId: 'b1' });
      for (const stop of [not('No files are copied.'), null]) {
        render({ ...FILES, use: 'empty' }, { choices: [db, past], stop });
        expect(options('data-choice')).toContain('Copied, original stopped');
        expect(byId('not-stopped')).toBeNull();
      }
    });

    it('does not offer them where the original cannot be stopped, and says why', () => {
      const stopRefused = 'Its server does not answer.';
      for (const stop of [not('No files are copied.'), null]) {
        render({ ...FILES, use: 'empty', stopRefused }, { stop });
        expect(byId('real-database')!.querySelector('select')).toBeNull();
        expect(inView(byId('not-stopped')!)).toContain(
          'Not copied: the original cannot be stopped',
        );
        expect(inView(byId('not-stopped')!)).not.toContain(stopRefused);
        expect(byId('not-stopped')!.textContent).toContain(stopRefused);
      }
    });

    it('says nothing of the stop on another cluster, where they never go', () => {
      render({
        ...FILES,
        use: 'empty',
        uses: ['empty'],
        origins: [],
        stopRefused: 'The copy is on another cluster.',
      });
      expect(byId('not-stopped')).toBeNull();
    });

    it('leads back to empty where Flui refuses to stop it for them', () => {
      const reason = 'Its files are copied only with the original stopped, and it cannot be.';
      render(
        { ...FILES, use: 'copy' },
        { refused: [{ component: 'web', field: null, reason }], stop: not('It takes too long.') },
      );
      expect(byId('data-refused')!.textContent).toContain(reason);
      byId('instead-empty')!.click();
      expect(choose.calls.mostRecent().args[0]).toEqual({ component: 'web', use: 'empty' });
    });
  });

  it('leads from a refusal straight to what can be done instead', () => {
    const refused = [{ component: 'db', field: null, reason: 'There is no backup of it.' }];
    render({ origins: ['backup'], from: 'backup' }, { refused, databases: [] });
    expect(byId('data-refused')!.textContent).toContain('There is no backup of it.');
    expect(byId('instead-copy')).toBeNull();
    byId('instead-fresh')!.click();
    expect(choose.calls.mostRecent().args[0]).toEqual({
      component: 'db',
      use: 'copy',
      from: 'backup',
      fresh: true,
    });
    byId('instead-empty')!.click();
    expect(choose.calls.mostRecent().args[0]).toEqual({ component: 'db', use: 'empty' });
  });

  it('says why there is no backup and no new one, and offers neither', () => {
    render({
      origins: ['live', 'backup'],
      noBackups: { code: 'none', reason: 'There is no backup of it.' },
      newBackup: { possible: false, code: 'not_protected', reason: 'Nothing backs it up now.' },
    });
    expect(options('data-choice')).toEqual(['Copied as it is now', 'Starts empty']);
    expect(byId('no-backup')!.textContent).toContain('There is no backup of it.');
    expect(byId('no-backup')!.textContent).toContain('Nothing backs it up now.');
  });

  it('says once what is the reason of both, and never that there are backups', () => {
    const why = { code: 'not_allowed' as const, reason: 'You may not copy it.' };
    render(
      {
        origins: ['backup'],
        from: 'backup',
        noBackups: why,
        newBackup: { possible: false, ...why },
      },
      { databases: [], refused: [{ component: 'db', field: null, reason: 'Not yours.' }] },
    );
    expect(options('data-choice')).toEqual(['Not chosen yet', 'Starts empty']);
    expect(byId('no-backup')!.textContent!.split(why.reason)).toHaveSize(2);
    expect(byId('instead-fresh')).toBeNull();
    expect(byId('instead-empty')).not.toBeNull();
    expect(byId('real-database')!.textContent).not.toMatch(/from a backup/i);
  });

  it('counts no tables and names no version of files', () => {
    render(
      { engine: 'files', confirm: 'approximate' },
      {
        databases: [
          {
            ...testRealPlan().databases[0],
            engine: 'files',
            version: null,
            tables: 0,
            bytes: 2048,
          },
        ],
      },
    );
    const text = byId('real-database')!.textContent!;
    expect(text).toContain('files, 2');
    expect(text).not.toContain('tables');
    expect(text).not.toContain('null');
    expect(options('data-choice')).toEqual(['With its files', 'Without its files']);
  });

  it('fills it from the last backup, until another one is chosen', () => {
    render({ origins: ['live', 'backup'], backups, moments: false });
    pick('data-choice', 'backup');
    expect(choose.calls.mostRecent().args[0]).toEqual({
      component: 'db',
      use: 'copy',
      from: 'backup',
    });
  });

  it('shows of what moment the data is, and brings it to another', () => {
    const at = '2026-12-20T10:00:00Z';
    render(
      { origins: ['live', 'backup'], backups, moments: true, from: 'backup', artifactId: 'b1', at },
      filled(at),
    );
    expect(byId('data-moment-of')!.textContent).toMatch(/^As it was on 20 Dec 2026/);
    expect(byId<HTMLSelectElement>('data-backup')!.value).toBe('b1');
    pick('data-backup', 'b2');
    expect(choose.calls.mostRecent().args[0]).toEqual({
      component: 'db',
      use: 'copy',
      from: 'backup',
      artifactId: 'b2',
    });
    const moment = byId<HTMLInputElement>('data-moment')!;
    moment.dispatchEvent(new Event('blur'));
    expect(choose).toHaveBeenCalledTimes(1);
    moment.value = '2026-12-20T12:30:15';
    moment.dispatchEvent(new Event('blur'));
    expect(choose.calls.mostRecent().args[0]).toEqual({
      component: 'db',
      use: 'copy',
      from: 'backup',
      artifactId: 'b1',
      at: new Date('2026-12-20T12:30:15').toISOString(),
    });
    moment.value = '';
    moment.dispatchEvent(new Event('blur'));
    expect(choose.calls.mostRecent().args[0].artifactId).toBe('b1');
  });

  it('keeps the backup it is filled from in the list when that is too old to be listed', () => {
    const [last] = backups;
    render(
      { origins: ['live', 'backup'], backups: [last], from: 'backup', artifactId: 'b1' },
      filled('2026-12-20T03:00:00Z'),
    );
    expect(byId<HTMLSelectElement>('data-backup')!.value).toBe('b1');
    expect(byId('data-moment-of')!.textContent).toMatch(/^As it was on 20 Dec 2026/);
  });
});
