import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { SandboxService } from '../../../core/services/sandbox.service';
import { ToastService } from '../../../shared/services/toast.service';
import { ConfirmOptions, ConfirmService } from '../../../ui/overlays/confirm';
import { ApplicationService } from '../../service/application.service';
import { ClusterService } from '../../service/cluster.service';
import { ProjectsService } from '../../service/projects.service';
import { StackAccess } from '../data/stack-access';
import { StackDetail, StacksService } from '../data/stacks.service';
import { CopiesService } from '../data/copies.service';
import { answered, testClone } from '../testing/copy-fixture';
import { testStack } from '../testing/stack-fixture';
import { HeldInstancesConfirm } from '../ui/held-instances-dialog';
import { StackOverview } from '../ui/stack-overview';
import { StackPage } from './stack-page';

describe('the page of a stack', () => {
  let fixture: ComponentFixture<unknown>;
  let page: StackPage;
  let agree: jasmine.Spy;
  let stacks: { read: jasmine.Spy; dissolve: jasmine.Spy };
  const cloning = jasmine.createSpy('cloning');
  let confirm: jasmine.Spy<(options: ConfirmOptions) => Promise<boolean>>;
  const mayChange = signal(true);
  const sandbox = signal(false);
  const tabs = () =>
    Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('.fl-tab'), (t) =>
      t.textContent?.trim(),
    );
  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';

  async function render(answer: () => Promise<StackDetail>): Promise<void> {
    stacks = {
      read: jasmine.createSpy('read').and.callFake(answer),
      dissolve: jasmine.createSpy('dissolve').and.resolveTo(),
    };
    confirm = jasmine.createSpy('confirm').and.resolveTo(true);
    agree = jasmine.createSpy('ask').and.resolveTo(true);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: ':id', component: StackPage, children: [{ path: '', component: StackOverview }] },
        ]),
        { provide: HeldInstancesConfirm, useValue: { ask: agree } },
        { provide: SandboxService, useValue: { inSandbox: sandbox } },
        { provide: StacksService, useValue: stacks },
        { provide: CopiesService, useValue: { cloning } },
        { provide: ConfirmService, useValue: { confirm } },
        {
          provide: StackAccess,
          useValue: { mayChange: () => mayChange(), mayCopyThis: () => mayChange() },
        },
        {
          provide: ApplicationService,
          useValue: {
            applicationGroups: signal([]),
            listedGroups: signal([]),
            applications: signal([{}]),
            loadApplications: jasmine.createSpy('loadApplications').and.resolveTo(),
          },
        },
        { provide: ClusterService, useValue: { clusters: signal([{ id: 'c1', name: 'main' }]) } },
        { provide: ProjectsService, useValue: { projects: signal([{ id: 'p1', name: 'Web' }]) } },
      ],
    });
    const harness = await RouterTestingHarness.create();
    page = await harness.navigateByUrl('/s1?project=p1', StackPage);
    fixture = harness.fixture;
    await fixture.whenStable();
    fixture.detectChanges();
  }

  beforeEach(() => {
    mayChange.set(true);
    sandbox.set(false);
  });

  it('shows the components, with the worst status of an install', async () => {
    await render(async () => testStack());
    expect(stacks.read).toHaveBeenCalledOnceWith('s1', 'p1');
    const rows = (fixture.nativeElement as HTMLElement).querySelectorAll(
      '[data-testid="stack-component"]',
    );
    expect(rows).toHaveSize(2);
    expect(rows[1].textContent).toContain('Failed');
    expect(text()).toContain('No shared dependencies');
  });

  it('says for as long as it exists that it was made with data of another, and what is left to set up', async () => {
    const step = {
      component: 'broker',
      name: 'definitions',
      what: 'definitions' as const,
      on: null,
      state: 'done' as const,
      optional: false,
      startedAt: '2026-12-27T10:00:00Z',
      endedAt: '2026-12-27T10:00:05Z',
      reason: null,
      log: '3 queues came along. The password of "app" did not.',
    };
    cloning.and.resolveTo(testClone({ state: null, steps: [step] }));
    const copiedData = {
      from: 'Shop',
      at: '2026-12-27T10:00:00Z',
      notAnonymized: true,
      reachesOriginal: true,
    };
    await render(async () => testStack({ copiedData }));
    await answered(fixture);
    expect(text()).toContain('Real data, not anonymized');
    expect(text()).toContain('It was made with real data that is not anonymized');
    expect(text()).toContain('The password of "app" did not.');
    expect(text()).toContain('What came along');
  });

  it('says of a copy that is done that nothing separates its network, unless Flui says it is apart', async () => {
    const at = '2026-12-27T10:00:00Z';
    for (const reachesOriginal of [true, undefined, false]) {
      const copiedData = { from: 'Shop', at, notAnonymized: false, reachesOriginal };
      await render(async () => testStack({ copiedData: copiedData as never }));
      await answered(fixture);
      expect(text()).toContain('It was made with data of Shop');
      expect(text().includes('Nothing separates its network')).toBe(reachesOriginal !== false);
      TestBed.resetTestingModule();
    }
  });

  it('says when only part of it is visible, and offers no change', async () => {
    mayChange.set(false);
    await render(async () => testStack({ partial: true }));
    expect(text()).toContain('You see part of this stack');
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('[data-testid="edit-stack"]'),
    ).toBeNull();
    expect(text()).not.toContain('Actions');
  });

  it('shows two notices and the rest on request', async () => {
    const notice = (n: number) => ({ kind: 'undeclared-link' as const, message: `notice ${n}` });
    await render(async () => testStack({ notices: [notice(1), notice(2), notice(3)] }));
    expect(text()).toContain('3 things to look at');
    expect(text()).not.toContain('notice 3');
    const more = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll(
        'button',
      ) as NodeListOf<HTMLButtonElement>,
    ).find((b) => b.textContent?.includes('Show 1 more'))!;
    more.click();
    fixture.detectChanges();
    expect(text()).toContain('notice 3');
  });

  it('tells a stack that is gone from one that could not be read', async () => {
    await render(async () => {
      throw new HttpErrorResponse({ status: 404, error: { message: 'Stack not found' } });
    });
    expect(text()).toContain('Stack not found');
  });

  it('says so with an API that has no stacks', async () => {
    await render(async () => {
      throw new HttpErrorResponse({ status: 404, error: { message: 'Cannot GET /x' } });
    });
    expect(text()).toContain('does not have stacks yet');
  });

  it('dissolves after saying that the applications stay, and not as a deletion', async () => {
    await render(async () => testStack());
    const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    const said = spyOn(TestBed.inject(ToastService), 'showSuccess');
    (page as unknown as { act(id: string): void }).act('dissolve');
    await answered(fixture);
    const [options] = confirm.calls.mostRecent().args;
    expect(options.destructive).toBeFalsy();
    expect(options.body).toContain('stay in Flui and keep running');
    expect(options.body).toContain('shop-api, web and db');
    expect(`${options.title} ${options.confirmLabel}`).not.toMatch(/delete|remove/i);
    expect(stacks.dissolve).toHaveBeenCalled();
    expect(said).toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith(['/apps/applications'], { replaceUrl: true });
  });

  it('names the repositories that lose the files of previews', async () => {
    await render(async () => ({
      ...testStack(),
      previewFiles: [
        { applicationId: 'api', repository: 'acme/shop' },
        { applicationId: 'web', repository: 'acme/shop' },
      ],
    }));
    confirm.and.resolveTo(false);
    (page as unknown as { act(id: string): void }).act('dissolve');
    await answered(fixture);
    expect(confirm.calls.mostRecent().args[0].body).toContain(
      'preview files out of acme/shop, or opens a pull request there.',
    );
  });

  it('shows the instances of a saved stack, and not in a trial area or while it is being made', async () => {
    await render(async () => testStack());
    expect(tabs()).toEqual(['Overview', 'Instances', 'Previews']);
    sandbox.set(true);
    fixture.detectChanges();
    expect(tabs()).toEqual([]);
  });

  it('dissolves with its temporary instances only once somebody agrees to lose them', async () => {
    await render(async () => testStack());
    const held = [{ id: 'i1', name: 'Shop (a1)', state: 'ready' }];
    const refusal = new HttpErrorResponse({ status: 409, error: { instances: held } });
    stacks.dissolve.and.returnValues(Promise.reject(refusal), Promise.resolve());
    spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    (page as unknown as { act(id: string): void }).act('dissolve');
    await answered(fixture);
    await new Promise((done) => setTimeout(done));
    expect(agree).toHaveBeenCalledOnceWith(jasmine.objectContaining({ name: 'Shop', held }));
    expect(stacks.dissolve.calls.allArgs().map(([, ids]) => ids)).toEqual([[], ['i1']]);
  });

  it('dissolves nothing when somebody would rather keep them', async () => {
    await render(async () => testStack());
    const error = { instances: [{ id: 'i1', name: 'Shop (a1)', state: 'ready' }] };
    stacks.dissolve.and.rejectWith(new HttpErrorResponse({ status: 409, error }));
    agree.and.resolveTo(false);
    const navigate = spyOn(TestBed.inject(Router), 'navigate');
    (page as unknown as { act(id: string): void }).act('dissolve');
    await answered(fixture);
    await new Promise((done) => setTimeout(done));
    expect(stacks.dissolve).toHaveBeenCalledTimes(1);
    expect(navigate).not.toHaveBeenCalled();
  });

  describe('while it is stopped for a copy', () => {
    const message = 'Since 10:00 UTC applications of this stack are stopped.';
    const stopped = () =>
      testStack({
        notices: [
          { kind: 'stopped-for-copy', message },
          { kind: 'undeclared-link', message: 'api uses a database.' },
        ],
      });
    const byId = (id: string) =>
      (fixture.nativeElement as HTMLElement).querySelectorAll(`[data-testid="${id}"]`);

    it('says it once, apart from what a person can put right', async () => {
      await render(async () => stopped());
      expect(text().split(message)).toHaveSize(2);
      expect(byId('stopped-for-copy')).toHaveSize(1);
      expect(byId('stack-notices')[0].textContent).toContain('One thing to look at');
      expect(byId('stack-notices')[0].textContent).not.toContain(message);
    });

    it('leads to the copy when that has a page of its own', async () => {
      const said = (instanceId?: string) =>
        testStack({ notices: [{ kind: 'stopped-for-copy', message, instanceId }] });
      await render(async () => said('i7'));
      expect(byId('stopped-for')[0].getAttribute('href')).toContain('/apps/stack-instances/i7?');
      TestBed.resetTestingModule();
      await render(async () => said());
      expect(byId('stopped-for-copy')).toHaveSize(1);
      expect(byId('stopped-for')).toHaveSize(0);
    });

    it('offers to edit the components only for what that puts right', async () => {
      const said = (kind: string) => testStack({ notices: [{ kind: kind as never, message }] });
      const edits = () => byId('stack-notices')[0].textContent?.includes('Edit components');
      await render(async () => said('undeclared-link'));
      expect(edits()).toBeTrue();
      TestBed.resetTestingModule();
      await render(async () => said('of-a-newer-flui'));
      expect(edits()).toBeFalse();
    });

    it('reads the stack again until it is over, and keeps it on screen when that fails', async () => {
      const every = spyOn(window, 'setTimeout').and.callThrough();
      let now: StackDetail | null = stopped();
      await render(async () => {
        if (!now) throw new HttpErrorResponse({ status: 503 });
        return now;
      });
      const tick = async () => {
        const wait = every.calls
          .all()
          .filter((c) => c.args[1] === 5_000)
          .at(-1)!;
        (wait.args[0] as () => void)();
        await answered(fixture);
      };
      now = null;
      await tick();
      expect(byId('not-read-again')).toHaveSize(1);
      expect(byId('stack-component')).toHaveSize(2);
      now = testStack();
      await tick();
      expect(byId('not-read-again')).toHaveSize(0);
      expect(byId('stopped-for-copy')).toHaveSize(0);
      const reads = stacks.read.calls.count();
      await tick();
      expect(stacks.read.calls.count()).toBe(reads);
    });
  });
});
