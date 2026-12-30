import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { PermissionService } from '../../../core/services/permission.service';
import { ConfirmService } from '../../../ui/overlays/confirm';
import { ClusterService } from '../../service/cluster.service';
import { CopiesService, InstanceDetail, InstanceRemoval } from '../data/copies.service';
import { InstancePageStore } from '../data/instance-page.store';
import { Previews, PreviewsService, PullRequest } from '../data/previews.service';
import { StacksService } from '../data/stacks.service';
import {
  answered,
  testData,
  testInstance,
  testLastBackup,
  testRealData,
  testRealPlan,
} from '../testing/copy-fixture';
import { testPreviews, testPullRequest } from '../testing/previews-fixture';
import { inView } from '../testing/in-view';
import { InstanceDialogs } from '../ui/instance-dialogs';
import { InstancePage } from './instance-page';

describe('the page of a temporary instance', () => {
  let fixture: ComponentFixture<InstancePage>;
  let copies: jasmine.SpyObj<CopiesService>;
  let previews: jasmine.SpyObj<PreviewsService>;
  let pullRequests: PullRequest[] = [];
  let reading: () => Promise<Previews>;
  const ALL = ['app:deploy', 'app:delete', 'cluster:manage'];
  const element = () => fixture.nativeElement as HTMLElement;
  const text = () => element().textContent ?? '';
  const ASLEEP = { since: '2026-12-27T08:00:00Z', by: 'person', stopped: true } as const;
  const page = () =>
    fixture.componentInstance as unknown as {
      actions(): { id: string; disabled?: boolean; hint?: string }[];
      act(id: string): void;
    };
  const action = (id: string) =>
    page()
      .actions()
      .find((a) => a.id === id);
  const act = (id: string) => page().act(id);
  const actions = () =>
    (fixture.componentInstance as unknown as { actions(): { id: string }[] })
      .actions()
      .map((a) => a.id);
  const button = (label: string) =>
    Array.from(element().querySelectorAll('button')).find((b) => b.textContent?.includes(label));
  const settle = () => answered(fixture);
  const asked = jasmine.createSpy('confirm').and.resolveTo(true);

  beforeEach(() => (reading = async () => testPreviews({ pullRequests })));

  async function render(over: Partial<InstanceDetail>, may = ALL): Promise<void> {
    copies = jasmine.createSpyObj<CopiesService>('CopiesService', [
      'instance',
      'retry',
      'abandon',
      'recreateData',
      'restoreData',
      'sleep',
      'wake',
      'planRealData',
      'takeRealData',
      'removalOf',
      'remove',
      'addressKeys',
    ]);
    copies.instance.and.resolveTo(testInstance(over));
    previews = jasmine.createSpyObj<PreviewsService>('PreviewsService', ['read', 'ask']);
    previews.read.and.callFake(() => reading());
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: CopiesService, useValue: copies },
        { provide: PreviewsService, useValue: previews },
        { provide: StacksService, useValue: { projectIds: async () => ['p1'] } },
        { provide: PermissionService, useValue: { can: (key: string) => may.includes(key) } },
        { provide: AuthService, useValue: { currentUser: signal({ userId: 'me' }) } },
        { provide: ConfirmService, useValue: { confirm: asked } },
        { provide: ClusterService, useValue: { clusters: signal([{ id: 'c1', name: 'main' }]) } },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: convertToParamMap({ id: 'i1' }),
              queryParamMap: convertToParamMap({ project: 'p1' }),
            },
          },
        },
      ],
    });
    fixture = TestBed.createComponent(InstancePage);
    fixture.detectChanges();
    await settle();
  }

  it('says that it is temporary, when it goes and where it answers', async () => {
    await render({ addresses: [{ component: 'web', url: 'https://try.example.com' }] });
    expect(text()).toContain('Temporary');
    expect(text()).toContain('Goes away in 2 days');
    expect(text()).toContain('https://try.example.com');
    expect(actions()).toEqual([
      'release',
      'extend',
      'versions',
      'empty-data',
      'real-data',
      'sleep',
      'remove',
    ]);
  });

  it('leads to the pull request it was made for, and says which commit runs', async () => {
    await render({
      origin: { via: 'pull_request', pullRequest: { repository: 'acme/web', number: 12 } } as never,
      versions: [
        { component: 'web', from: 'pull_request', ref: '12', digest: null, commit: '4f1c2e9aa0' },
      ],
    });
    const link = element().querySelector<HTMLAnchorElement>(
      '[data-testid="instance-pull-request"]',
    );
    expect(link?.href).toBe('https://github.com/acme/web/pull/12');
    expect(text()).toContain('Pull request #12 (4f1c2e9)');
  });

  it('says why the version of a pull request cannot be released', async () => {
    await render({
      versions: [
        { component: 'web', from: 'pull_request', ref: '12', digest: null, commit: '4f1c2e9aa0' },
      ],
    });
    expect(action('release')).toEqual(jasmine.objectContaining({ disabled: true }));
    expect(action('release')?.hint).toContain('Built for a pull request');
  });

  it('is put to sleep only after a yes', async () => {
    await render({ fallsAsleepAt: new Date(Date.now() + 5.5 * 3_600_000).toISOString() });
    expect(text()).toContain('Falls asleep in 5 hours if nobody visits it');
    copies.sleep.and.resolveTo(testInstance({ state: 'asleep', asleep: ASLEEP }));
    act('sleep');
    await settle();
    expect(copies.sleep).toHaveBeenCalledTimes(1);
    expect(text()).toContain('Its data is kept.');
  });

  it('says that a visit wakes it up only when there is an address to visit', async () => {
    for (const addresses of [[{ component: 'web', url: 'https://try.example.com' }], null]) {
      TestBed.resetTestingModule();
      await render({ addresses });
      copies.sleep.and.resolveTo(testInstance({ state: 'asleep', asleep: ASLEEP }));
      act('sleep');
      await settle();
      const { body } = asked.calls.mostRecent().args[0];
      expect(body.includes('A visit wakes it up')).toBe(!!addresses);
      expect(body).toContain('Its data');
    }
  });

  it('asleep, holds back what needs it awake and says why, but not its end', async () => {
    await render({
      state: 'asleep',
      asleep: { ...ASLEEP, by: 'idle' },
      lastError: 'It could not be woken: there is no room.',
    });
    expect(text()).toContain('as nobody was visiting it');
    expect(text()).toContain('It could not be woken: there is no room.');
    for (const held of ['versions', 'empty-data']) {
      expect(action(held)).toEqual(
        jasmine.objectContaining({ disabled: true, hint: 'Wake it up first' }),
      );
    }
    for (const free of ['release', 'extend', 'remove']) {
      expect(action(free)?.disabled).toBeFalsy();
    }
    expect(action('sleep')).toBeUndefined();
  });

  it('shows that it wakes up, not that it is prepared', async () => {
    await render({ state: 'asleep', asleep: ASLEEP });
    copies.wake.and.resolveTo(testInstance({ state: 'preparing', asleep: ASLEEP }));
    button('Wake up')!.click();
    await settle();
    expect(text()).toContain('Waking up');
    expect(text()).not.toContain('Being prepared');
    expect(action('versions')?.hint).toBe('Once it is awake');
  });

  it('has no sleep with an API that does not know it', async () => {
    await render({ asleep: undefined, fallsAsleepAt: undefined });
    expect(action('sleep')).toBeUndefined();
  });

  it('shows how far it is and what is not running yet', async () => {
    await render({
      state: 'preparing',
      attempt: {
        operationId: 'o',
        status: 'running' as never,
        progress: 45,
        waitingFor: ['db'],
        trouble: null,
        error: null,
      },
    });
    expect(text()).toContain('45% · Waiting for: db');
  });

  it('starts again on data that needs a check only once somebody says it is good', async () => {
    await render({ state: 'needs_check' });
    copies.retry.and.resolveTo(testInstance({ state: 'preparing' }));
    const go = element().querySelector<HTMLButtonElement>('[data-testid="go-on"]')!;
    expect(go.disabled).toBeTrue();
    element().querySelector<HTMLInputElement>('[data-testid="data-checked"]')!.click();
    fixture.detectChanges();
    go.click();
    await settle();
    expect(copies.retry).toHaveBeenCalledOnceWith({ id: 'i1', projectId: 'p1' }, true);
  });

  describe('of a pull request, with data in doubt', () => {
    const doubtful: Partial<InstanceDetail> = {
      state: 'needs_check',
      origin: {
        via: 'pull_request',
        pullRequest: { repository: 'acme/api', number: 12, fork: false },
      } as InstanceDetail['origin'],
    };
    const waits = testPullRequest({ state: 'waiting', note: 'Its data may be half changed.' });
    const byId = <T extends HTMLElement>(id: string) =>
      element().querySelector<T>(`[data-testid="${id}"]`);
    const go = () => byId<HTMLButtonElement>('go-on');
    const vouch = async () => {
      byId('data-checked')!.click();
      fixture.detectChanges();
      go()!.click();
      await settle();
    };
    const conflict = (code: string, message: string) =>
      new HttpErrorResponse({ status: 409, error: { code, message } });
    const NEWER = conflict('STACK_INSTANCE_NEWER_COMMIT', 'Pull request #12 has a newer commit.');

    beforeEach(() => (pullRequests = [waits]));
    afterEach(() => (pullRequests = []));

    it('runs its last commit, not the one that stopped, and then shows it being built', async () => {
      await render(doubtful);
      expect(byId('last-commit')?.textContent).toContain('Commit 4f1c2e9 waits');
      expect(go()!.textContent).toContain('Run the last commit');
      expect(go()!.disabled).toBeTrue();
      previews.ask.and.callFake(async () => {
        pullRequests = [{ ...waits, state: 'building', note: null }];
        return pullRequests[0];
      });
      await vouch();
      expect(previews.ask).toHaveBeenCalledOnceWith(
        { projectId: 'p1', id: 's1' },
        { number: 12, repository: 'acme/api', dataChecked: true },
      );
      expect(copies.retry).not.toHaveBeenCalled();
      expect(byId('commit-building')?.textContent).toContain('Commit 4f1c2e9 is being built');
      expect(byId('instance-needs-check')).toBeNull();
      expect(byId('data-chosen')).not.toBeNull();
      expect(go()).toBeNull();
    });

    it('keeps what was said of the data while the page is read again', async () => {
      await render(doubtful);
      byId('data-checked')!.click();
      copies.instance.and.callFake(async () => testInstance(doubtful));
      fixture.debugElement.injector.get(InstancePageStore).refresh();
      await settle();
      expect(previews.read).toHaveBeenCalledTimes(2);
      expect(go()!.disabled).toBeFalse();
    });

    it('says why the last commit stopped, and can be asked for once more', async () => {
      pullRequests = [{ ...waits, state: 'stopped', note: 'The build failed.' }];
      await render(doubtful);
      expect(inView(byId('last-commit')!)).toContain('Commit 4f1c2e9 stopped');
      expect(byId('last-commit')!.textContent).toContain('The build failed.');
      expect(go()).not.toBeNull();
    });

    it('is tried again as it is without a stack, or once its pull request is closed', async () => {
      const again = async (over: Partial<InstanceDetail>) => {
        await render({ ...doubtful, ...over });
        copies.retry.and.resolveTo(testInstance({ state: 'preparing' }));
        expect(go()!.textContent).toContain('Try again');
        await vouch();
        expect(copies.retry).toHaveBeenCalledOnceWith({ id: 'i1', projectId: 'p1' }, true);
        expect(previews.ask).not.toHaveBeenCalled();
      };
      await again({ stackId: null });
      TestBed.resetTestingModule();
      pullRequests = [{ ...waits, state: 'closed' }];
      await again({});
    });

    it('offers to try again when it turns out to be closed', async () => {
      await render(doubtful);
      previews.ask.and.rejectWith(conflict('PREVIEW_PULL_REQUEST_CLOSED', 'It is closed.'));
      await vouch();
      expect(go()!.textContent).toContain('Try again');
      expect(go()!.disabled).toBeFalse();
    });

    it('offers the last commit when a newer one turns out to wait', async () => {
      pullRequests = [{ ...waits, state: 'closed' }];
      await render(doubtful);
      copies.retry.and.rejectWith(NEWER);
      await vouch();
      expect(byId('newer-commit')?.textContent).toContain('Pull request #12 has a newer commit.');
      expect(go()!.textContent).toContain('Run the last commit');
      expect(go()!.disabled).toBeFalse();
      previews.ask.and.resolveTo({ ...waits, state: 'building', note: null });
      go()!.click();
      await settle();
      expect(previews.ask).toHaveBeenCalled();
      expect(byId('newer-commit')).toBeNull();
    });

    it('asks for the last commit even when the pull requests cannot be read', async () => {
      reading = async () => Promise.reject(new HttpErrorResponse({ status: 500 }));
      await render(doubtful);
      expect(byId('last-commit')).toBeNull();
      expect(go()!.disabled).toBeTrue();
      expect(go()!.textContent).toContain('Run the last commit');
    });
  });

  describe('with data of the original', () => {
    const DATA = [...ALL, 'data:copy'];
    const byId = (id: string) => element().querySelector<HTMLElement>(`[data-testid="${id}"]`);
    const inDialog = <T extends HTMLElement>(selector: string) =>
      document.querySelector<T>(`.cdk-overlay-container ${selector}`)!;

    it('says so for as long as it is there, and which step checked it', async () => {
      await render({ realData: testRealData() });
      expect(byId('real-mark')?.textContent).toContain('Real data');
      const said = byId('copy-real-data')!.textContent;
      expect(said).toContain('declared as anonymizing and checked by anonymize of api');
      expect(said).not.toContain('names and addresses of real people');
    });

    it('says it louder when it is not anonymized', async () => {
      const databases = [{ name: 'db', checkedBy: [] }];
      await render({ realData: testRealData({ databases, notAnonymized: true }) });
      expect(byId('real-mark')?.textContent).toContain('not anonymized');
      expect(byId('real-mark')?.className).toContain('error');
      expect(byId('copy-real-data')!.textContent).toContain('names and addresses');
    });

    it('says of what moment data from a backup is', async () => {
      const choice = {
        component: 'db',
        use: 'copy' as const,
        from: 'backup' as const,
        takenAt: '2026-12-20T03:00:00Z',
      };
      await render({ realData: testRealData({ choices: [choice] }) });
      expect(byId('copy-real-data')!.textContent).toContain('as it was on 20 Dec 2026');
    });

    it('says while the original is stopped for it, and past its time that it may still be', async () => {
      const at = (minutes: number) => new Date(Date.now() + minutes * 60_000).toISOString();
      const stopped = (since: number, until: number) =>
        testRealData({
          state: 'copying',
          originalStopped: { since: at(since), until: at(until) },
        });
      await render({ state: 'preparing', realData: stopped(-2, 13) });
      expect(byId('original-stopped')!.textContent).toContain('stopped for this copy');
      TestBed.resetTestingModule();
      await render({ state: 'preparing', realData: stopped(-20, -5) });
      expect(byId('original-stopped')!.textContent).toContain('may still be stopped');
    });

    it('says that a new backup is taken first, until it is there', async () => {
      const choice = {
        component: 'db',
        use: 'copy' as const,
        from: 'backup' as const,
        fresh: true,
      };
      await render({ realData: testRealData({ state: 'copying', choices: [choice] }) });
      expect(byId('copy-real-data')!.textContent).toContain(
        'from a new backup, which is taken first',
      );
    });

    it('says how far the copy is', async () => {
      await render({
        state: 'preparing',
        realData: testRealData({ state: 'copying', copiedAt: null, databases: [] }),
      });
      expect(byId('real-stage')?.textContent).toContain('Being copied');
    });

    it('has no mark once other data took its place', async () => {
      await render({ realData: testRealData({ state: 'gone', databases: [] }) });
      expect(byId('real-mark')).toBeNull();
      expect(byId('copy-real-data')!.textContent).toContain('no longer in it');
    });

    it('offers to copy again or start empty when it was emptied, not to try again', async () => {
      const realData = testRealData({ state: 'cleared', databases: [] });
      await render({ state: 'failed', lastError: 'The check failed.', realData }, DATA);
      expect(byId('copy-real-data')).toBeNull();
      expect(byId('copy-data-again')).not.toBeNull();
      expect(byId('empty-instead')).not.toBeNull();
      expect(button('Try again')).toBeUndefined();
    });

    it('stays marked for what was saved of it, whatever runs now', async () => {
      await render({
        realData: testRealData({ state: 'saved', saved: true, notAnonymized: true }),
      });
      expect(byId('real-mark')?.textContent).toContain('not anonymized');
      expect(byId('copy-real-data')!.textContent).toContain('What was saved of it is real data');
      expect(byId('real-stage')!.textContent).toContain('goes with the instance');
    });

    it('says what of the original was not copied', async () => {
      const choices = [
        { component: 'db', use: 'copy' as const },
        { component: 'cache', use: 'empty' as const },
      ];
      await render({ realData: testRealData({ choices }) });
      expect(byId('real-inside')!.textContent).toContain('started empty: cache');
    });

    it('says which role is missing to take that data, and offers nothing with an older API', async () => {
      await render({});
      expect(action('real-data')).toEqual(
        jasmine.objectContaining({
          disabled: true,
          hint: 'You need a role that allows copying data',
        }),
      );
      TestBed.resetTestingModule();
      await render({ realData: undefined }, DATA);
      expect(action('real-data')).toBeUndefined();
    });

    it('is not offered to an instance that runs the code of a fork', async () => {
      const pullRequest = { repository: 'acme/web', number: 12, fork: true };
      await render({ origin: { via: 'pull_request', pullRequest } as never }, DATA);
      expect(action('real-data')).toBeUndefined();
    });

    it('is put back from what was saved only by who may copy data', async () => {
      const over = {
        realData: testRealData({ saved: true }),
        data: testData({ savedAt: '2026-12-27T09:59:00Z' }),
      };
      await render(over);
      expect(action('restore-data')?.disabled).toBeTrue();
      TestBed.resetTestingModule();
      await render({ ...over, state: 'needs_check' });
      expect(byId('data-restore')!.querySelector('button')!.disabled).toBeTrue();
      expect(byId('restore-needs-role')!.textContent).toContain('a role that allows copying');
      TestBed.resetTestingModule();
      await render(over, DATA);
      expect(action('restore-data')?.disabled).toBeFalsy();
    });

    it('says why its data cannot be copied again without the role', async () => {
      const realData = testRealData({ state: 'cleared', databases: [] });
      await render({ state: 'failed', lastError: 'The check failed.', realData });
      expect(byId('copy-data-again')).toBeNull();
      expect(byId('copy-needs-role')!.textContent).toContain('a role that allows copying');
      expect(byId('empty-instead')).not.toBeNull();
    });

    it('replaces its data after the name is typed', async () => {
      await render({}, DATA);
      const key = { component: 'api', name: 'SALT_KEY', known: true, use: 'new' as const };
      copies.planRealData.and.resolveTo(testRealPlan({ dataKeys: [key] }));
      copies.takeRealData.and.resolveTo(
        testInstance({ state: 'preparing', realData: testRealData({ state: 'waiting' }) }),
      );
      act('real-data');
      await settle();
      expect(
        document.querySelectorAll('.cdk-overlay-container [data-testid="data-key"] input'),
      ).toHaveSize(2);
      const go = inDialog<HTMLButtonElement>('[data-testid="take-real-data"]');
      expect(go.disabled).toBeTrue();
      const input = inDialog<HTMLInputElement>('#real-data-confirm');
      input.value = 'Shop';
      input.dispatchEvent(new Event('input'));
      await settle();
      go.click();
      await settle();
      expect(copies.takeRealData).toHaveBeenCalledOnceWith(
        { id: 'i1', projectId: 'p1' },
        {
          confirm: 'Shop',
          databases: [
            { component: 'db', use: 'copy' },
            { component: 'cache', use: 'empty' },
          ],
          dataKeys: [{ component: 'api', name: 'SALT_KEY', use: 'new' }],
        },
      );
      expect(byId('copy-real-data')!.textContent).toContain('waits for the data');
    });
  });

  it('starts again after a failure without that question', async () => {
    await render({ state: 'failed', lastError: 'web did not start.' });
    copies.retry.and.resolveTo(testInstance({ state: 'preparing' }));
    expect(text()).toContain('web did not start.');
    expect(element().querySelector('[data-testid="data-checked"]')).toBeNull();
    button('Try again')!.click();
    await settle();
    expect(copies.retry).toHaveBeenCalledOnceWith({ id: 'i1', projectId: 'p1' }, false);
  });

  it('says nothing of its data when there is nothing to say', async () => {
    await render({});
    expect(element().querySelector('[data-testid="instance-data"]')).toBeNull();
  });

  it('shows what ran on its data, what was left out and when it was saved', async () => {
    const step = {
      component: 'api',
      name: 'migrate',
      what: 'step' as const,
      on: 'update' as const,
      state: 'failed' as const,
      optional: false,
      startedAt: '2026-12-27T10:00:00Z',
      endedAt: '2026-12-27T10:01:05Z',
      reason: 'It ended with code 1.',
      log: 'relation "orders" already exists',
    };
    await render({
      data: testData({
        steps: [step, { ...step, name: 'seed', state: 'done', reason: null, log: null }],
        notes: ['"web": its steps were left out.'],
        savedAt: '2026-12-27T09:59:00Z',
      }),
    });
    const rows = element().querySelectorAll('[data-testid="data-step"]');
    expect(rows[0].textContent).toContain('1 min 5 s');
    expect(rows[0].textContent).toContain('It ended with code 1.');
    expect(rows[0].querySelector('[data-testid="data-log"]')?.textContent).toContain('orders');
    expect(rows[1].querySelector('details')).toBeNull();
    expect(text()).toContain('"web": its steps were left out.');
    expect(element().querySelector('[data-testid="data-saved"]')).not.toBeNull();
    expect(actions()).toContain('restore-data');
  });

  const saved = testData({ savedAt: '2026-12-27T09:59:00Z' });

  it('puts the ways out of data in doubt together, and not in the menu too', async () => {
    await render({ state: 'needs_check', data: saved });
    copies.restoreData.and.resolveTo(testInstance({ state: 'preparing' }));
    for (const way of ['keep', 'restore', 'empty']) {
      expect(element().querySelector(`[data-testid="data-${way}"]`)).not.toBeNull();
    }
    expect(actions()).toEqual(['release', 'extend', 'versions', 'remove']);
    element().querySelector<HTMLButtonElement>('[data-testid="data-restore"] button')!.click();
    await settle();
    expect(copies.restoreData).toHaveBeenCalledOnceWith({ id: 'i1', projectId: 'p1' });
  });

  it('offers to save whatever is on a volume, whichever application keeps it', async () => {
    await render({});
    const store = fixture.debugElement.injector.get(InstancePageStore);
    const found = (volumes: object[], volumesKnown = true) =>
      copies.removalOf.and.resolveTo({ volumes, volumesKnown } as InstanceRemoval);
    found([{ name: 'uploads' }]);
    expect(await store.canSaveData()).toBeTrue();
    found([]);
    expect(await store.canSaveData()).toBeFalse();
    found([], false);
    expect(await store.canSaveData()).toBeTrue();
  });

  it('does not offer to restore what was never saved', async () => {
    await render({ state: 'needs_check' });
    copies.recreateData.and.resolveTo(testInstance({ state: 'preparing' }));
    expect(element().querySelector('[data-testid="data-restore"]')).toBeNull();
    element().querySelector<HTMLButtonElement>('[data-testid="data-empty"] button')!.click();
    await settle();
    expect(copies.recreateData).toHaveBeenCalled();
  });

  it('leaves the data alone while it is being prepared, and for whoever may not deploy', async () => {
    await render({ state: 'preparing', data: saved });
    expect(actions()).toEqual(['release', 'extend', 'versions', 'remove']);
    TestBed.resetTestingModule();
    await render({ data: saved }, ['app:delete']);
    expect(actions()).toEqual(['remove']);
  });

  const blocked: Partial<InstanceDetail> = {
    state: 'removal_blocked',
    remains: [{ kind: 'volume', name: 'data', where: 'main', reason: 'In use.', leftToYou: true }],
  };

  it('lists what is left of a blocked removal, and lets an administrator stop waiting', async () => {
    await render(blocked);
    copies.abandon.and.resolveTo(testInstance({ state: 'abandoned' }));
    expect(element().querySelector('[data-testid="instance-remain"]')?.textContent).toContain(
      'In use.',
    );
    button('Stop waiting')!.click();
    await settle();
    expect(copies.abandon).toHaveBeenCalled();
    expect(text()).toContain('Its removal was given up');
  });

  it('does not offer that to somebody else', async () => {
    await render(blocked, ['app:delete']);
    expect(button('Stop waiting')).toBeUndefined();
    expect(button('Try the removal again')).toBeDefined();
  });

  it('can be removed only with the permission, which the API asks of whoever made it too', async () => {
    await render({ requestedBy: 'me' }, []);
    expect(actions()).toEqual([]);
    TestBed.resetTestingModule();
    await render({ requestedBy: 'other' }, ['app:delete']);
    expect(actions()).toEqual(['remove']);
  });

  it('says beside trying again which new backup it loads, and how old that is', async () => {
    const said = () =>
      Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll('[data-testid="waiting-backup"]'),
        (line) => line.textContent,
      );
    const takenAt = new Date(Date.now() - 3 * 86_400_000).toISOString();
    const newBackups = [{ component: 'db', artifactId: 'b1', takenAt }];
    for (const state of ['failed', 'needs_check'] as const) {
      await render({ state, newBackups });
      expect(said()).toEqual([
        jasmine.stringMatching(
          /loads the backup of db taken on .* \(3 days ago\), not a newer one/,
        ),
      ]);
      TestBed.resetTestingModule();
    }
    await render({ state: 'failed', newBackups: [] });
    expect(said()).toEqual([]);
    TestBed.resetTestingModule();
    await render({ state: 'failed', newBackups: undefined });
    expect(said()).toEqual([]);
  });

  it('says that its pull request is closed, and what keeps it, only when it goes sooner', async () => {
    await render({ goesAwayAt: new Date(Date.now() + 5.5 * 3_600_000).toISOString() });
    const end = () => element().querySelector('[data-testid="instance-end"]')!.textContent;
    expect(end()).toContain('Goes away in 5 hours');
    expect(end()).toContain('because its pull request is closed. Reopening it keeps the instance.');
    act('extend');
    await settle();
    expect(document.querySelector('[data-testid="goes-sooner"]')!.textContent).toContain(
      'still goes away on',
    );
    TestBed.resetTestingModule();
    await render({});
    expect(end()).not.toContain('pull request');
  });

  const addresses = [{ component: 'web', url: 'https://try.example.com' }];

  it('says what it can reach, and that anybody can open it', async () => {
    await render({
      addresses,
      signIn: false,
      usedByAnybody: ['"mail" of the original'],
      network: {
        mode: 'listed',
        means: 'It reaches only the addresses listed.',
        addresses: [{ address: '198.51.100.0/24', ports: [{ port: 53, protocol: 'UDP' }] }],
      },
    });
    const byId = (id: string) => element().querySelector(`[data-testid="${id}"]`);
    expect(byId('network-means')!.textContent).toContain('It reaches only the addresses listed.');
    expect(byId('reaches')!.textContent).toContain('53/UDP');
    expect(text()).toContain('It works on addresses, not on names.');
    expect(byId('open-to-anybody')!.textContent).toContain('without signing in');
    expect(byId('open-to-anybody')!.textContent).toContain(
      'and use "mail" of the original through it',
    );
    expect(byId('address-keys')).toBeNull();
  });

  it('says that anybody can open it before it has an address too', async () => {
    const said = () => element().querySelector('[data-testid="open-to-anybody"]');
    await render({ state: 'preparing', addresses: null, signIn: false });
    expect(said()!.textContent).toContain('without signing in');
  });

  it('says nothing of the network with an older API', async () => {
    await render({ addresses, network: undefined, signIn: undefined, usedByAnybody: undefined });
    expect(element().querySelector('[data-testid="network-means"]')).toBeNull();
    expect(element().querySelector('[data-testid="address-keys"]')).toBeNull();
    expect(element().querySelector('[data-testid="open-to-anybody"]')).toBeNull();
  });

  it('asks for the keys of its addresses only when somebody wants them', async () => {
    await render({ addresses });
    copies.addressKeys.and.resolveTo([]);
    expect(copies.addressKeys).not.toHaveBeenCalled();
    element().querySelector<HTMLButtonElement>('[data-testid="address-keys"]')!.click();
    await settle();
    expect(copies.addressKeys).toHaveBeenCalledOnceWith({ id: 'i1', projectId: 'p1' });
  });

  describe('whose removal waits for a last backup', () => {
    const dialogs = () => spyOn(fixture.debugElement.injector.get(InstanceDialogs), 'remove');
    const removing = (over: Parameters<typeof testLastBackup>[0], may = ALL) =>
      render({ state: 'removal_blocked', lastBackup: testLastBackup(over) }, may);

    it('says that nothing was removed and why, and offers both ways on', async () => {
      await removing({});
      const said = element().querySelector('[data-testid="last-backup-blocked"]')?.textContent;
      expect(said).toContain('Nothing was removed.');
      expect(said).toContain('The storage "backups-eu" did not answer.');
      expect(text()).toContain('Not backed up');
      expect(element().querySelector('[data-testid="instance-blocked"]')).toBeNull();
      const remove = dialogs();
      button('Try again')!.click();
      button('Remove without a last backup')!.click();
      expect(remove.calls.allArgs().map(([, lastBackup]) => lastBackup)).toEqual([true, false]);
    });

    it('leaves the keyboard on the page once the button that asked is gone', async () => {
      await removing({});
      document.body.append(element());
      fixture.autoDetectChanges();
      copies.removalOf.and.resolveTo({
        applications: [],
        databases: [],
        volumes: [],
        notes: [],
        volumesKnown: true,
        lastBackup: { possible: true, reason: null, databases: [], notKept: [], keptUntil: '' },
      } as unknown as InstanceRemoval);
      const going = testLastBackup({ state: 'going', reason: null });
      copies.remove.and.resolveTo(testInstance({ state: 'removing', lastBackup: going }));
      button('Try again')!.focus();
      button('Try again')!.click();
      await settle();
      const confirm = document.querySelector<HTMLButtonElement>('[data-testid="remove-instance"]')!;
      confirm.focus();
      confirm.click();
      await settle();
      expect(button('Try again')).toBeUndefined();
      expect(document.activeElement?.tagName).toBe('H1');
    });

    it('offers nothing to somebody who may not remove it', async () => {
      await removing({}, ['app:deploy']);
      expect(text()).toContain('Nothing was removed.');
      expect(button('Try again')).toBeUndefined();
      expect(button('Remove without a last backup')).toBeUndefined();
    });

    it('says which databases are stored while it goes on', async () => {
      await render({
        state: 'removing',
        lastBackup: testLastBackup({
          state: 'going',
          reason: null,
          databases: [
            { name: 'db', destination: 'backups-eu', stored: true },
            { name: 'events', destination: 'backups-eu', stored: false },
          ],
        }),
      });
      const rows = Array.from(element().querySelectorAll('[data-testid="last-backup-database"]'));
      expect(rows.map((row) => row.textContent?.replace(/\s+/g, ' ').trim())).toEqual([
        jasmine.stringMatching(/^db ?in backups-eu ?Stored$/),
        jasmine.stringMatching(/^events ?in backups-eu ?Not stored yet$/),
      ] as unknown as string[]);
      expect(text()).toContain('Being backed up');
    });

    it('says that it wakes up for it', async () => {
      const said = { reason: null, databases: [], automatic: false };
      const lastBackup = testLastBackup({ state: 'waking', ...said });
      await render({ state: 'preparing', asleep: { ...ASLEEP, by: 'idle' }, lastBackup });
      expect(text()).toContain('It wakes up for its last backup, then goes away');
      expect(text()).not.toContain('Its end came');
      expect(text()).toContain('Waking up');
    });

    it('does not hide that it could not be woken for it', async () => {
      const reason = 'It could not be woken: there is no room.';
      const lastBackup = testLastBackup({ state: 'asleep', reason });
      await render({ state: 'asleep', asleep: { ...ASLEEP, by: 'idle' }, lastBackup });
      expect(inView(element())).toContain('Nothing was removed. Why');
      expect(inView(element())).not.toContain(reason);
      expect(text()).toContain(reason);
    });
  });
});
