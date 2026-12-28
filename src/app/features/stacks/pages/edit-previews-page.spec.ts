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
        { provide: StacksService, useValue: { read: async () => testStack() } },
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
    expect(navigate).toHaveBeenCalledWith(['/apps/stacks', 's1', 'previews'], jasmine.anything());
  });

  it('needs no yes to turn everything off, and says what stays', async () => {
    previews.read.and.resolveTo({ ...testPreviews(), update: false, remove: false });
    previews.plan.and.resolveTo(testPreviewsPlan({ create: false }));
    await render();
    await press('switch-create');
    await press('review-previews');
    expect(byId('plan-off').textContent).toContain('stay until they end');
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
    expect(byId('workflow-change').textContent).toContain('on: pull_request');
    expect(byId('previews-readable').textContent).toContain('STRIPE_KEY');
    expect(byId('save-previews').disabled).toBeTrue();
  });

  it('cannot save what the API would refuse', async () => {
    previews.plan.and.resolveTo(
      testPreviewsPlan({ blocked: [{ code: 'X', message: 'The app may not write there.' }] }),
    );
    await render();
    await press('switch-create');
    await press('review-previews');
    expect(byId('previews-blocked').textContent).toContain('The app may not write there.');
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
    const said = byId('previews-remove').textContent!.replace(/\s+/g, ' ');
    expect(said).toContain('Shop (a1b2c3), of #9 in acme/api');
    expect(said).toContain('An instance you cannot see, of #4 in acme/web');
    expect(said).toContain('removes instances at once, with the data inside them');
    expect(said).toContain('Their pull request is closed already.');
    expect(said).not.toContain('acked up');
    expect(text()).toContain('Remove these instances at once, with the data inside them.');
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
    expect(byId('previews-remove').textContent).toContain('GitHub could not say');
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
      expect(said).toContain('removes instances, after a backup of their databases');
      expect(said).toContain('Backed up first.');
      expect(said).not.toContain('their end has come');
      expect(text()).toContain('Remove these instances after a backup of their databases.');
      await press('agree-previews');
      await press('agree-to-lose');
      previews.plan.and.resolveTo(testPreviewsPlan({ lastBackup: true, removesNow: [lost] }));
      await press('save-previews');
      expect(previews.save).not.toHaveBeenCalled();
      expect(text()).toContain(`Not backed up. ${NEVER_READY}`);
      expect(text()).toContain('Saving this may remove instances without a backup');
      expect(text()).toContain('Remove these instances, even without a backup.');
    });

    it('is asked about again when one that was to stay goes', async () => {
      const stays = testGone(4, { notBackedUpBecause: STAYS });
      const said = await reviewed({ lastBackup: true, removesNow: [stays] });
      expect(said).toContain(STAYS);
      expect(said).not.toContain('at once');
      expect(said).not.toContain('with the data inside them');
      await press('agree-previews');
      await press('agree-to-lose');
      previews.plan.and.resolveTo(testPreviewsPlan({ lastBackup: true, removesNow: [lost] }));
      await press('save-previews');
      expect(previews.save).not.toHaveBeenCalled();
      expect(byId('previews-changed')).not.toBeNull();
    });

    it('tells those apart that go without one', async () => {
      const hidden = testGone(9, { instanceId: null, name: null });
      const said = await reviewed({ lastBackup: true, removesNow: [backed, hidden] });
      expect(said).toContain('and some may go without a backup');
      expect(said).toMatch(
        /of #4 in acme\/web Backed up first\..*of #9 in acme\/web Not backed up\. You may not see why\./,
      );
      expect(text()).toContain('Remove these instances, even those that go without a backup.');
    });

    it('is said too when backups are turned off while one goes on, and that an end may be why', async () => {
      const said = await reviewed({ lastBackup: false, removesNow: [backed, testGone(9)] });
      expect(said).toContain('closed already, or their end has come.');
      expect(said).toContain('Backed up first.');
      expect(said).toContain('Not backed up.');
      expect(said).not.toContain('with the data inside them');
    });

    it('is said of none when GitHub did not say which go', async () => {
      const said = await reviewed({ lastBackup: true, removesNow: null });
      expect(said).toContain('may remove instances, after a backup where one can be made');
      expect(text()).toContain('Remove them, after a backup where one can be made.');
    });

    it('is lost at once when GitHub did not say which go and there are no backups', async () => {
      const said = await reviewed({ lastBackup: false, removesNow: null });
      expect(said).toContain('may remove instances at once, with the data inside them');
      expect(text()).toContain('Remove them at once, with the data inside them.');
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
    expect(byId('previews-changed').textContent).toContain('Nothing was saved');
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
    expect(text()).toContain('Kept 30 days, then deleted.');
    expect(byId('never-backed-up')).toBeNull();
    await press('preview-last-backup');
    expect(byId('never-backed-up').textContent).toContain('code of another repository');
    await press('review-previews');
    expect(previews.plan.calls.mostRecent().args[1].lastBackup).toBeTrue();
    expect(text()).toContain('Its databases are backed up before Flui removes it');
    expect(text().split('one that never became ready')).toHaveSize(2);
    expect(text()).toContain('removes instances, after a backup where one can be made');
    expect(byId('previews-remove').textContent).not.toContain('acked up');
    expect(text()).not.toContain('with the data inside them');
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
});
