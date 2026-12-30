import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { MaskModeService } from '../../../core/services/mask-mode.service';
import { ClusterStatus } from '../../model/cluster.models';
import { ApplicationService } from '../../service/application.service';
import { ClusterService } from '../../service/cluster.service';
import { PreviewsService } from '../data/previews.service';
import { StackAccess } from '../data/stack-access';
import { StacksService } from '../data/stacks.service';
import { answered } from '../testing/copy-fixture';
import { inView } from '../testing/in-view';
import {
  OFF,
  testGone,
  testOlderGone,
  testPreviews,
  testPreviewsPlan,
  testSaved,
} from '../testing/previews-fixture';
import { testStack } from '../testing/stack-fixture';
import { EditPreviewsPage } from './edit-previews-page';

describe('changing the previews of a stack', () => {
  let fixture: ComponentFixture<EditPreviewsPage>;
  let previews: jasmine.SpyObj<PreviewsService>;
  let navigate: jasmine.Spy;
  const masked = signal(false);
  let stack = testStack();
  const STACK = { projectId: 'p1', id: 's1' };
  const element = () => fixture.nativeElement as HTMLElement;
  const text = () => (element().textContent ?? '').replace(/\s+/g, ' ');
  const byId = <T extends HTMLElement = HTMLButtonElement>(id: string) =>
    element().querySelector<T>(`[data-testid="${id}"]`)!;
  const press = async (id: string) => {
    byId(id).click();
    await answered(fixture);
  };
  const choose = async (value: string) => {
    const select = element().querySelector<HTMLSelectElement>(
      '[data-testid="workflow-choice"] select',
    )!;
    select.value = value;
    select.dispatchEvent(new Event('change'));
    await answered(fixture);
  };

  async function render(mayChange = true): Promise<void> {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: PreviewsService, useValue: previews },
        { provide: MaskModeService, useValue: { enabled: masked } },
        { provide: StacksService, useValue: { read: async () => stack } },
        { provide: StackAccess, useValue: { mayChange: () => mayChange } },
        {
          provide: ApplicationService,
          useValue: { applications: signal([]), loadApplications: async () => undefined },
        },
        {
          provide: ClusterService,
          useValue: {
            clusters: signal([
              { id: 'c1', name: 'main', status: ClusterStatus.ACTIVE },
              { id: 'c2', name: 'second', status: ClusterStatus.ACTIVE },
            ]),
            loadClusters: async () => undefined,
          },
        },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: convertToParamMap({ id: 's1' }),
              queryParamMap: convertToParamMap({ project: 'p1' }),
            },
          },
        },
      ],
    });
    navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    fixture = TestBed.createComponent(EditPreviewsPage);
    fixture.detectChanges();
    await answered(fixture);
  }

  beforeEach(() => {
    masked.set(false);
    stack = testStack();
    previews = jasmine.createSpyObj<PreviewsService>('PreviewsService', ['read', 'plan', 'save']);
    previews.read.and.resolveTo(OFF);
    previews.plan.and.resolveTo(testPreviewsPlan());
    previews.save.and.resolveTo(testSaved());
  });

  it('has nothing to review while nothing changes', async () => {
    await render();
    expect(byId('review-previews').disabled).toBeTrue();
    await press('switch-create');
    expect(byId('review-previews').disabled).toBeFalse();
  });

  it('saves all of it, only after the plan and a yes', async () => {
    previews.read.and.resolveTo(testPreviews({ hours: 24 }));
    await render();
    await press('switch-comment');
    await press('review-previews');
    expect(byId('save-previews').disabled).toBeTrue();
    expect(text()).toContain('in my name');
    await press('agree-previews');
    await press('save-previews');
    const request = {
      create: true,
      update: true,
      remove: true,
      recreate: false,
      comment: true,
      hours: 24,
      removeAfterHours: null,
      onForcePush: 'keep',
      lastBackup: false,
    } as const;
    expect(previews.plan.calls.allArgs()).toEqual([
      [STACK, request],
      [STACK, request],
    ]);
    expect(previews.save).toHaveBeenCalledOnceWith(STACK, { ...request, removes: [] });
    expect(navigate).toHaveBeenCalledWith(
      ['/apps/stacks', 's1', 'previews'],
      jasmine.objectContaining({ replaceUrl: true }),
    );
  });

  it('needs no yes to turn everything off, and says what stays', async () => {
    previews.read.and.resolveTo({ ...testPreviews(), update: false, remove: false });
    previews.plan.and.resolveTo(testPreviewsPlan({ create: false }));
    await render();
    await press('switch-create');
    await press('review-previews');
    expect(byId('plan-off').textContent).toContain('Instances stay until their end');
    expect(byId('agree-previews')).toBeNull();
    expect(byId('save-previews').disabled).toBeFalse();
  });

  it('shows what changes in the repositories and what others could read', async () => {
    previews.plan.and.resolveTo(
      testPreviewsPlan({
        adds: [
          {
            component: 'api',
            repository: 'acme/api',
            branch: 'main',
            path: '.github/workflows/flui-preview.yml',
            secrets: ['FLUI_PREVIEW'],
            workflowYaml: 'on: pull_request',
          },
        ],
        copiedAsIs: [{ component: 'api', variable: 'STRIPE_KEY' }],
      }),
    );
    await render();
    expect(byId('delivery')).toBeNull();
    await choose('setUp');
    element().querySelectorAll<HTMLInputElement>('input[type="radio"]')[1].click();
    await answered(fixture);
    await press('review-previews');
    expect(previews.plan.calls.mostRecent().args[1]).toEqual(
      jasmine.objectContaining({ setUp: ['api'], delivery: 'pull-request' }),
    );
    expect(byId('workflow-change').textContent).toContain('FLUI_PREVIEW');
    expect(inView(byId('workflow-file'))).toMatch(/\.yml on \S+, \d+ secrets?$/);
    expect(byId('workflow-change').textContent).toContain('on: pull_request');
    expect(byId('previews-readable').textContent).toContain('STRIPE_KEY');
    expect(inView(byId('previews-readable'))).toBe(
      'Whoever opens a pull request can read 1 value of this stack Which',
    );
    expect(byId('save-previews').disabled).toBeTrue();
  });

  it('cannot save what the API would refuse', async () => {
    previews.plan.and.resolveTo(
      testPreviewsPlan({
        blocked: [{ code: 'X', message: 'The app may not write there. Give it leave.' }],
      }),
    );
    await render();
    await press('switch-create');
    await press('review-previews');
    expect(inView(byId('previews-blocked'))).toContain('The app may not write there. Details');
    expect(byId('previews-blocked').textContent).toContain('Give it leave.');
    expect(byId('agree-previews')).toBeNull();
    expect(byId('save-previews').disabled).toBeTrue();
  });

  it('saves nothing over what somebody else saved meanwhile', async () => {
    await render();
    await press('switch-create');
    await press('review-previews');
    await press('agree-previews');
    previews.read.and.resolveTo(testPreviews({ actsAs: 'ada' }));
    await press('save-previews');
    expect(previews.save).not.toHaveBeenCalled();
    byId('previews-overtaken').querySelector('button')!.click();
    await answered(fixture);
    expect(byId<HTMLInputElement>('switch-update').checked).toBeTrue();
    expect(byId('previews-overtaken')).toBeNull();
  });

  it('stays to say what is left for a person', async () => {
    previews.save.and.resolveTo(
      testSaved({
        changed: [
          {
            component: 'api',
            pullRequestUrl: 'https://github.com/acme/api/pull/40',
            left: ['The secret FLUI_PREVIEW'],
          },
        ],
      }),
    );
    await render();
    await press('switch-create');
    await press('review-previews');
    await press('agree-previews');
    await press('save-previews');
    expect(byId('to-merge').querySelector('a')?.href).toBe('https://github.com/acme/api/pull/40');
    expect(byId('leftovers').textContent).toContain('api: The secret FLUI_PREVIEW');
    expect(navigate).not.toHaveBeenCalled();
  });

  it('keeps the choices when saving fails', async () => {
    previews.save.and.rejectWith(
      new HttpErrorResponse({ status: 503, error: { message: 'GitHub does not answer.' } }),
    );
    await render();
    await press('switch-create');
    await press('review-previews');
    await press('agree-previews');
    await press('save-previews');
    expect(byId('previews-error').textContent).toContain('GitHub does not answer.');
    expect(byId('save-previews').disabled).toBeFalse();
  });

  it('is closed to who may not change the stack', async () => {
    await render(false);
    expect(text()).toContain('You cannot change these previews');
    expect(previews.read).not.toHaveBeenCalled();
  });

  it('waits while names are hidden', async () => {
    masked.set(true);
    await render();
    expect(text()).toContain('Mask mode is on');
    expect(byId('review-previews')).toBeNull();
  });

  const pick = async (id: string, value: string) => {
    const select = element().querySelector<HTMLSelectElement>(`#${id}`)!;
    select.value = value;
    select.dispatchEvent(new Event('change'));
    await answered(fixture);
  };

  it('sends back a setting it does not know', async () => {
    const later = { ...testPreviews(), fromLater: { hours: 30 } };
    previews.read.and.resolveTo(later);
    await render();
    await press('switch-comment');
    await press('review-previews');
    await press('agree-previews');
    await press('save-previews');
    for (const spy of [previews.plan, previews.save]) {
      const request = spy.calls.mostRecent().args[1] as object;
      expect(request).toEqual(jasmine.objectContaining({ fromLater: { hours: 30 } }));
      for (const key of ['actsAs', 'forks', 'problem', 'components', 'pullRequests', 'workflows']) {
        expect(key in request)
          .withContext(key)
          .toBeFalse();
      }
    }
  });

  it('sees that somebody else changed a setting it does not know', async () => {
    previews.read.and.resolveTo(testPreviews());
    await render();
    await press('switch-comment');
    previews.read.and.resolveTo({ ...testPreviews(), later: true } as never);
    await press('review-previews');
    expect(byId('previews-overtaken')).not.toBeNull();
  });

  it('asks how long a removal waits only while there is one', async () => {
    previews.read.and.resolveTo(testPreviews({ removeAfterHours: 5 }));
    await render();
    expect(element().querySelector<HTMLSelectElement>('#preview-wait')!.value).toBe('5');
    await pick('preview-wait', '24');
    await pick('preview-force-push', 'recreate');
    await press('review-previews');
    expect(previews.plan.calls.mostRecent().args[1]).toEqual(
      jasmine.objectContaining({ removeAfterHours: 24, onForcePush: 'recreate' }),
    );
    element().querySelector<HTMLButtonElement>('button[flButton="ghost"]')!.click();
    await answered(fixture);
    await press('switch-remove');
    expect(element().querySelector('#preview-wait')).toBeNull();
    await press('review-previews');
    expect(previews.plan.calls.mostRecent().args[1].removeAfterHours).toBeNull();
  });

  it('knows no wait and no rewritten history with an older API', async () => {
    const older = testPreviews() as Partial<ReturnType<typeof testPreviews>>;
    delete older.removeAfterHours;
    delete older.onForcePush;
    previews.read.and.resolveTo(older as ReturnType<typeof testPreviews>);
    await render();
    expect(element().querySelector('#preview-wait, #preview-force-push')).toBeNull();
    await press('switch-remove');
    await press('review-previews');
    expect('removeAfterHours' in previews.plan.calls.mostRecent().args[1]).toBeFalse();
  });

  const GOES = 'Saving this removes 2 instances at once, with the data inside.';

  it('saves what removes instances at once only after a second yes, and lists them', async () => {
    const removesNow = [
      testGone(9, { repository: 'acme/api', name: 'Shop (a1b2c3)' }),
      testGone(4, { instanceId: null, name: null }),
    ];
    previews.read.and.resolveTo(testPreviews());
    previews.plan.and.resolveTo(testPreviewsPlan({ remove: true, removesNow }));
    previews.save.and.resolveTo(testSaved({ removesNow, notes: [GOES] }));
    await render();
    await press('review-previews');
    const said = inView(byId('previews-remove'));
    expect(said).toContain('Shop (a1b2c3) acme/api #9');
    expect(said).toContain('Not visible to you acme/web #4');
    expect(said).toContain('2 instances go away now, with their data');
    expect(said).toContain('Pull request closed.');
    expect(said).not.toContain('acked up');
    expect(text()).toContain('Remove them with their data');
    await press('agree-previews');
    expect(byId('save-previews').disabled).toBeTrue();
    await press('agree-to-lose');
    await press('save-previews');
    expect(previews.save).toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
    expect(text()).toContain(GOES);
  });

  it('asks for it too when GitHub could not say which are closed', async () => {
    previews.read.and.resolveTo(testPreviews());
    previews.plan.and.resolveTo(testPreviewsPlan({ removesNow: null, notes: ['#9 may go.'] }));
    await render();
    await press('review-previews');
    expect(byId('previews-remove').textContent).toContain('GitHub does not say');
    expect(text()).toContain('#9 may go.');
    await press('agree-previews');
    expect(byId('save-previews').disabled).toBeTrue();
    await press('agree-to-lose');
    await press('save-previews');
    expect('removes' in previews.save.calls.mostRecent().args[1]).toBeFalse();
  });

  it('asks again when GitHub still cannot say, and names others by then', async () => {
    const unsaid = (which: string) =>
      testPreviewsPlan({ removesNow: null, notes: [`GitHub does not say of ${which}.`] });
    previews.read.and.resolveTo(testPreviews());
    previews.plan.and.resolveTo(unsaid('#9'));
    await render();
    await press('review-previews');
    await press('agree-previews');
    await press('agree-to-lose');
    previews.plan.and.resolveTo(unsaid('#9, #4'));
    await press('save-previews');
    expect(previews.save).not.toHaveBeenCalled();
    expect(text()).toContain('GitHub does not say of #9, #4.');
    expect(byId<HTMLInputElement>('agree-to-lose').checked).toBeFalse();
    await press('agree-to-lose');
    await press('save-previews');
    expect(previews.save).toHaveBeenCalledTimes(1);
  });

  it('holds both yeses while it saves', async () => {
    previews.read.and.resolveTo(testPreviews());
    previews.plan.and.resolveTo(testPreviewsPlan({ removesNow: null }));
    previews.save.and.returnValue(new Promise(() => undefined));
    await render();
    await press('review-previews');
    await press('agree-previews');
    await press('agree-to-lose');
    await press('save-previews');
    expect(byId<HTMLInputElement>('agree-to-lose').disabled).toBeTrue();
    expect(byId<HTMLInputElement>('agree-previews').disabled).toBeTrue();
  });

  describe('what becomes of the data in those that go', () => {
    const reviewed = async (over: Parameters<typeof testPreviewsPlan>[0]) => {
      previews.read.and.resolveTo(testPreviews({ lastBackup: true }));
      previews.plan.and.resolveTo(testPreviewsPlan(over));
      await render();
      await press('review-previews');
      return byId('previews-remove').textContent!.replace(/\s+/g, ' ');
    };
    const NEVER_READY = 'This instance never became ready, so there is nothing to keep.';
    const STAYS = 'Its backup destination is gone. It is not removed until somebody chooses.';
    const backed = testGone(4, { backedUp: true });
    const lost = testGone(4, { notBackedUpBecause: NEVER_READY });

    it('is backed up first, and a yes counts no more once it is not', async () => {
      const said = await reviewed({ lastBackup: true, removesNow: [backed] });
      expect(said).toContain('1 instance goes away now, databases backed up first');
      expect(said).toContain('Backed up first');
      expect(said).not.toContain('past their end');
      expect(text()).toContain('Back them up and remove them');
      await press('agree-previews');
      await press('agree-to-lose');
      previews.plan.and.resolveTo(testPreviewsPlan({ lastBackup: true, removesNow: [lost] }));
      await press('save-previews');
      expect(previews.save).not.toHaveBeenCalled();
      expect(text()).toContain(NEVER_READY);
      expect(inView(byId('previews-remove'))).toBe(
        '1 instance goes away now, without a backup Pull request closed. ' +
          'Shop (4) Removed, no backup acme/web #4 Why',
      );
      expect(text()).toContain('Remove them, even without a backup');
    });

    it('is asked about again when one that was to stay goes', async () => {
      const stays = testGone(4, { notBackedUpBecause: STAYS, stays: true });
      const said = await reviewed({ lastBackup: true, removesNow: [stays] });
      expect(said).toContain(STAYS);
      expect(inView(byId('previews-remove'))).toContain('1 instance stays until you choose');
      expect(said).not.toContain('goes away');
      expect(text()).toContain('Leave them there until I choose');
      await press('agree-previews');
      await press('agree-to-lose');
      previews.plan.and.resolveTo(
        testPreviewsPlan({ lastBackup: true, removesNow: [{ ...stays, stays: false }] }),
      );
      await press('save-previews');
      expect(previews.save).not.toHaveBeenCalled();
      expect(byId('previews-changed')).not.toBeNull();
    });

    it('tells those apart that go without one', async () => {
      const lostToo = testGone(9);
      await reviewed({ lastBackup: true, removesNow: [backed, lostToo] });
      const said = inView(byId('previews-remove'));
      expect(said).toContain('2 instances go away now, 1 without a backup');
      expect(said).toMatch(/Shop \(4\) Backed up first.*Shop \(9\) Removed, no backup/);
      expect(text()).toContain('Remove them, even without a backup');
    });

    it('counts those that stay apart from those that go', async () => {
      const stays = testGone(9, { notBackedUpBecause: STAYS, stays: true });
      await reviewed({ lastBackup: true, removesNow: [backed, stays] });
      const said = inView(byId('previews-remove'));
      expect(said).toContain(
        '1 instance goes away now, databases backed up first. 1 stays until you choose',
      );
      expect(said).toContain('Shop (9) Stays until you choose');
    });

    const hidden = testGone(9, { instanceId: null, name: null, backedUp: null, stays: null });

    it('is not known when somebody may see none of them', async () => {
      await reviewed({ lastBackup: true, removesNow: [hidden] });
      const said = inView(byId('previews-remove'));
      expect(said).toContain('1 instance may go, not visible to you');
      expect(said).not.toContain('goes');
      expect(text()).toContain('Remove them, even without a backup');
      expect(text()).not.toContain('Leave them there');
    });

    it('is not said of one that somebody may not see', async () => {
      const stays = testGone(5, { stays: true });
      await reviewed({ lastBackup: true, removesNow: [backed, hidden, stays] });
      const said = inView(byId('previews-remove'));
      expect(said).toContain(
        '1 instance goes away now, databases backed up first. ' +
          '1 may go, not visible to you. 1 stays until you choose',
      );
      expect(said).toContain('Not visible to you May go');
      expect(said).not.toContain('Not backed up');
      expect(byId('previews-remove').textContent).toContain('You may not see this instance.');
      expect(text()).toContain('Remove them, even without a backup');
    });

    it('is said too when backups are turned off while one goes on, and that an end may be why', async () => {
      const said = await reviewed({ lastBackup: false, removesNow: [backed, testGone(9)] });
      expect(said).toContain('Pull request closed, or past their end.');
      expect(said).toContain('Backed up first');
      expect(said).toContain('Removed, no backup');
      expect(said).not.toContain('with their data');
    });

    it('is said of none when GitHub did not say which go', async () => {
      const said = await reviewed({ lastBackup: true, removesNow: null });
      expect(said).toContain('Some instances may go away now, backed up where possible');
      expect(text()).toContain('Remove them, even without a backup');
    });

    it('is lost at once when GitHub did not say which go and there are no backups', async () => {
      const said = await reviewed({ lastBackup: false, removesNow: null });
      expect(said).toContain('Some instances may go away now, with their data');
      expect(text()).toContain('Remove them with their data');
    });

    it('does not say that all stay while some go as everything is turned off', async () => {
      await reviewed({ create: false, removesNow: [backed] });
      expect(byId('plan-off').textContent).toContain('The other instances stay');
    });
  });

  it('saves nothing when it would remove others by then, and asks again', async () => {
    const nine = testGone(9, { repository: 'acme/api' });
    const four = testGone(4, { name: 'Shop (d4e5f6)' });
    previews.read.and.resolveTo(testPreviews());
    previews.plan.and.resolveTo(testPreviewsPlan({ removesNow: [nine] }));
    await render();
    await press('review-previews');
    await press('agree-previews');
    await press('agree-to-lose');
    previews.plan.and.resolveTo(testPreviewsPlan({ removesNow: [four, nine] }));
    await press('save-previews');
    expect(previews.save).not.toHaveBeenCalled();
    expect(byId('previews-changed').textContent).toContain('Not saved');
    expect(byId('previews-remove').textContent).toContain('Shop (d4e5f6)');
    expect(byId<HTMLInputElement>('agree-to-lose').checked).toBeFalse();
    expect(byId('save-previews').disabled).toBeTrue();
    previews.plan.and.resolveTo(testPreviewsPlan({ removesNow: [nine, four] }));
    await press('agree-to-lose');
    await press('save-previews');
    expect(previews.save.calls.allArgs().map(([, { removes }]) => removes)).toEqual([
      [
        { repository: 'acme/web', number: 4 },
        { repository: 'acme/api', number: 9 },
      ],
    ]);
  });

  it('asks again too when Flui finds others only while saving', async () => {
    const error = { code: 'STACK_PREVIEWS_REMOVE_MORE', message: 'It would remove #4 as well.' };
    previews.read.and.resolveTo(testPreviews());
    previews.save.and.rejectWith(new HttpErrorResponse({ status: 409, error }));
    await render();
    await press('review-previews');
    await press('agree-previews');
    const gone = testGone(4, { instanceId: null, name: null });
    previews.plan.and.returnValues(
      Promise.resolve(testPreviewsPlan()),
      Promise.resolve(testPreviewsPlan({ removesNow: [gone] })),
    );
    await press('save-previews');
    expect(byId('previews-changed').textContent).toContain('It would remove #4 as well.');
    expect(byId('previews-error')).toBeNull();
    expect(byId('save-previews').disabled).toBeTrue();
  });

  it('backs the databases up before a removal only when somebody asks, and says so', async () => {
    const means = 'These go without a backup all the same: one that never became ready.';
    previews.read.and.resolveTo(testPreviews());
    previews.plan.and.resolveTo(
      testPreviewsPlan({ lastBackup: true, removesNow: [testOlderGone(4)], notes: [means] }),
    );
    await render();
    expect(byId<HTMLInputElement>('preview-last-backup').checked).toBeFalse();
    expect(text()).toContain('Kept 30 days.');
    expect(byId('never-backed-up')).toBeNull();
    await press('preview-last-backup');
    expect(byId('never-backed-up').textContent).toContain('code of another repository');
    expect(inView(byId('never-backed-up'))).toBe('Some go without a backup');
    await press('review-previews');
    expect(previews.plan.calls.mostRecent().args[1].lastBackup).toBeTrue();
    expect(byId('plan-on').textContent).toContain('Database backup where possible, kept 30 days');
    expect(text().split('one that never became ready')).toHaveSize(2);
    expect(inView(element())).not.toContain('one that never became ready');
    expect(text()).toContain('1 instance goes away now, backed up where possible');
    expect(byId('previews-remove').querySelector('fl-status')).toBeNull();
    expect(text()).not.toContain('with their data');
  });

  it('offers no backup before a removal with an older API', async () => {
    const older = testPreviews() as Partial<ReturnType<typeof testPreviews>>;
    delete older.lastBackup;
    previews.read.and.resolveTo(older as ReturnType<typeof testPreviews>);
    await render();
    expect(byId('preview-last-backup')).toBeNull();
    await press('switch-remove');
    await press('review-previews');
    expect('lastBackup' in previews.plan.calls.mostRecent().args[1]).toBeFalse();
  });

  for (const removesNow of [[], undefined]) {
    it(`asks nothing more when ${removesNow ? 'none goes' : 'an older API says nothing of it'}`, async () => {
      previews.read.and.resolveTo(testPreviews({ removeAfterHours: 72 }));
      previews.plan.and.resolveTo(
        testPreviewsPlan({ remove: true, removesNow, notes: ['Forks are not built.'] }),
      );
      await render();
      await pick('preview-wait', '');
      await press('review-previews');
      expect(byId('agree-to-lose')).toBeNull();
      expect(text()).toContain('Forks are not built.');
    });
  }

  it('keeps what the API writes at length for who opens it', async () => {
    const [note, reason] = ['A long note of the API.', 'It looks like a secret of the original.'];
    previews.plan.and.resolveTo(
      testPreviewsPlan({
        notes: [note, 'Another.'],
        needed: [{ component: 'api', variable: 'STRIPE_KEY', reason } as never],
      }),
    );
    await render();
    await press('switch-create');
    await press('review-previews');
    expect(byId('previews-notes').textContent).toContain(note);
    expect(byId('previews-without').parentElement!.textContent).toContain(reason);
    const seen = inView(element());
    expect(seen).toContain('Good to know (2)');
    expect(seen).toContain('api: STRIPE_KEY Not copied');
    expect(seen).not.toContain(note);
    expect(seen).not.toContain(reason);
    byId('previews-notes').querySelector('details')!.open = true;
    expect(inView(element())).toContain(note);
  });

  for (const [signIn, shares, open] of [
    [false, false, true],
    [false, true, false],
    [undefined, false, false],
  ] as const) {
    it(`warns of instances anybody can open only when they are (${signIn}, ${shares})`, async () => {
      stack = testStack({
        instanceDefaults: signIn === undefined ? null : ({ signIn } as never),
        sharedDependencies: shares ? [{ name: 'mail' } as never] : [],
      });
      const older: Partial<ReturnType<typeof testPreviewsPlan>> = testPreviewsPlan();
      delete older.noted;
      previews.plan.and.resolveTo(older as ReturnType<typeof testPreviewsPlan>);
      await render();
      await press('switch-create');
      await press('review-previews');
      expect(!!byId('previews-open')).toBe(open);
    });
  }

  it('has what matters in view, once, and what the API writes behind it', async () => {
    stack = testStack({ instanceDefaults: { signIn: false } as never });
    previews.plan.and.resolveTo(
      testPreviewsPlan({
        removesNow: null,
        copiedAsIs: [{ component: 'api', variable: 'TOKEN' } as never],
        noted: [
          { code: 'closed_unknown', message: 'Not known: #9.' },
          { code: 'values_readable', message: 'Give them another value.' },
          { code: 'open_to_anybody', message: 'Open, at length.' },
          { code: 'left_behind', message: 'First left.' },
          { code: 'left_behind', message: 'Second left.' },
        ],
      }),
    );
    await render();
    await press('switch-create');
    await press('review-previews');
    const seen = inView(element());
    expect(seen.split('Anybody with its address can open an instance')).toHaveSize(2);
    expect(seen).toContain('Whoever opens a pull request can read 1 value of this stack');
    expect(seen).toContain('2 instances no longer follow their pull requests');
    expect(seen.split('Some instances may go away now')).toHaveSize(2);
    expect(seen).not.toContain('Good to know');
    for (const [where, says] of [
      ['previews-remove', 'Not known: #9.'],
      ['previews-readable', 'Give them another value.'],
      ['note-open_to_anybody', 'Open, at length.'],
      ['note-left_behind', 'Second left.'],
    ]) {
      expect(seen).not.toContain(says);
      expect(byId(where).textContent).toContain(says);
    }
  });

  it('sends to read them before saving when nobody can tell what the notes are about', async () => {
    const older: Partial<ReturnType<typeof testPreviewsPlan>> = testPreviewsPlan({
      notes: ['It costs minutes.', 'Values can be read.'],
    });
    delete older.noted;
    previews.plan.and.resolveTo(older as ReturnType<typeof testPreviewsPlan>);
    await render();
    await press('switch-create');
    await press('review-previews');
    const unread = byId('notes-unread');
    expect(inView(unread)).toContain('2 notes to read before saving');
    expect(unread.textContent).toContain('Values can be read.');
    expect(inView(element())).not.toContain('Good to know');

    previews.plan.and.resolveTo({ ...older, removesNow: null } as never);
    await press('save-previews');
    TestBed.resetTestingModule();
    await render();
    await press('switch-create');
    await press('review-previews');
    expect(byId('notes-unread')).toBeNull();
    expect(inView(byId('previews-remove'))).toContain('Read the notes before saving (2)');
    expect(byId('previews-remove').textContent).toContain('It costs minutes.');
  });

  it('has in view what it does not know, by its first sentence', async () => {
    previews.plan.and.resolveTo(
      testPreviewsPlan({
        noted: [{ code: 'brand_new' as never, message: 'It eats your data. Look first.' }],
      }),
    );
    await render();
    await press('switch-create');
    await press('review-previews');
    expect(inView(element())).toContain('It eats your data.');
    expect(inView(element())).not.toContain('Look first.');
    expect(text()).toContain('Look first.');
  });

  it('tells a job that stays switched off from the values that are missing', async () => {
    const confirm = (over: object) => ({ component: 'api', required: false, ...over }) as never;
    previews.plan.and.resolveTo(
      testPreviewsPlan({
        toConfirm: [
          confirm({ field: 'env.URL', variable: 'URL' }),
          confirm({ field: 'job nightly', variable: null }),
        ],
      }),
    );
    await render();
    await press('switch-create');
    await press('review-previews');
    expect(inView(byId('previews-without'))).toBe('api: URL Leads outside the stack');
    expect(inView(byId('previews-off'))).toBe('api: job nightly');
  });

  it('says what goes, and whether it is backed up, once it is saved', async () => {
    const saved = async (over: Parameters<typeof testSaved>[0]) => {
      TestBed.resetTestingModule();
      previews.read.and.resolveTo(testPreviews());
      previews.save.and.resolveTo(testSaved({ notes: ['x'], ...over }));
      await render();
      await press('switch-create');
      await press('review-previews');
      await press('agree-previews');
      await press('save-previews');
      return inView(byId('saved-removes'));
    };
    const noted = [{ code: 'removes_now' as const, message: 'It goes, at length.' }];
    expect(await saved({ lastBackup: true, removesNow: [testGone(4)], noted })).toContain(
      '1 instance goes away now, without a backup',
    );
    expect(byId('saved-removes').textContent).toContain('It goes, at length.');
    expect(byId('note-removes_now')).toBeNull();
    expect(await saved({ lastBackup: true, removesNow: null })).toContain(
      'Some instances may go away now, backed up where possible',
    );
  });

  it('says after saving which instances are left behind', async () => {
    previews.read.and.resolveTo(testPreviews());
    previews.save.and.resolveTo(
      testSaved({ notes: ['x'], noted: [{ code: 'left_behind', message: 'It stays.' }] }),
    );
    await render();
    await press('switch-create');
    await press('review-previews');
    await press('agree-previews');
    await press('save-previews');
    expect(inView(element())).toContain('1 instance no longer follows its pull request');
    expect(inView(element())).not.toContain('It stays.');
    expect(text()).toContain('It stays.');
  });
});
