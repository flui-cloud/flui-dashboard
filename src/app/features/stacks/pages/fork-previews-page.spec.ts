import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { MaskModeService } from '../../../core/services/mask-mode.service';
import { PermissionService } from '../../../core/services/permission.service';
import { ClusterStatus } from '../../model/cluster.models';
import { ApplicationService } from '../../service/application.service';
import { ClusterService } from '../../service/cluster.service';
import { ForksPlan, PreviewsService } from '../data/previews.service';
import { StackAccess } from '../data/stack-access';
import { StacksService } from '../data/stacks.service';
import { answered } from '../testing/copy-fixture';
import { testPreviews } from '../testing/previews-fixture';
import { inView } from '../testing/in-view';
import { testStack } from '../testing/stack-fixture';
import { ForkPreviewsPage } from './fork-previews-page';

const PLAN: ForksPlan = {
  clusterId: 'c2',
  clusterName: 'second',
  adds: [],
  blocked: [],
  protects: ['No value of the stack is given to them.'],
  doesNotProtect: ['A flaw of the system they share.', 'What they send out.'],
  needs: ['Turn on a setting of GitHub. It is off by default.'],
  found: ['The application billing runs there.'],
};
const FORKS = { clusterId: 'c2', by: 'ada', at: '2026-12-27T10:00:00Z' };

describe('allowing pull requests from forks', () => {
  let fixture: ComponentFixture<ForkPreviewsPage>;
  let previews: jasmine.SpyObj<PreviewsService>;
  let navigate: jasmine.Spy;
  const masked = signal(false);
  const isAdmin = signal(true);
  const loaded = signal(true);
  const element = () => fixture.nativeElement as HTMLElement;
  const text = () => (element().textContent ?? '').replace(/\s+/g, ' ');
  const byId = <T extends HTMLElement = HTMLButtonElement>(id: string) =>
    element().querySelector<T>(`[data-testid="${id}"]`)!;
  const select = () => element().querySelector<HTMLSelectElement>('#fork-cluster')!;
  const press = async (id: string) => {
    byId(id).click();
    await answered(fixture);
  };
  const choose = async (value: string) => {
    select().value = value;
    select().dispatchEvent(new Event('change'));
    await answered(fixture);
  };

  async function render(extra = true): Promise<void> {
    const cluster = (id: string, name: string, clusterType = 'workload') => ({
      id,
      name,
      clusterType,
      status: ClusterStatus.ACTIVE,
    });
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: PreviewsService, useValue: previews },
        { provide: MaskModeService, useValue: { enabled: masked } },
        { provide: PermissionService, useValue: { isAdmin, loaded } },
        { provide: StacksService, useValue: { read: async () => testStack() } },
        { provide: StackAccess, useValue: { mayCopyThis: () => true } },
        {
          provide: ApplicationService,
          useValue: { applications: signal([]), loadApplications: async () => undefined },
        },
        {
          provide: ClusterService,
          useValue: {
            clusters: signal([
              cluster('c1', 'main'),
              cluster('c9', 'control', 'control'),
              ...(extra ? [cluster('c2', 'second')] : []),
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
    fixture = TestBed.createComponent(ForkPreviewsPage);
    fixture.detectChanges();
    await answered(fixture);
  }

  beforeEach(() => {
    masked.set(false);
    isAdmin.set(true);
    loaded.set(true);
    previews = jasmine.createSpyObj<PreviewsService>('PreviewsService', [
      'read',
      'planForks',
      'allowForks',
    ]);
    previews.read.and.resolveTo(testPreviews());
    previews.planForks.and.resolveTo(PLAN);
    previews.allowForks.and.resolveTo({ ...testPreviews({ forks: FORKS }), changed: [] });
  });

  it('is for an administrator only', async () => {
    isAdmin.set(false);
    await render();
    expect(text()).toContain('Only an administrator can allow them');
    expect(previews.read).not.toHaveBeenCalled();
    expect(byId('save-forks')).toBeNull();
  });

  it('waits to know who is looking', async () => {
    isAdmin.set(false);
    loaded.set(false);
    await render();
    expect(text()).not.toContain('Only an administrator');
    isAdmin.set(true);
    loaded.set(true);
    await answered(fixture);
    expect(select()).not.toBeNull();
  });

  it('offers neither the cluster of the stack nor the one Flui runs on', async () => {
    await render();
    expect([...select().options].map(({ value }) => value)).toEqual(['', 'c2']);
  });

  it('says that another cluster is needed when there is none', async () => {
    await render(false);
    expect(text()).toContain('There is no other cluster');
    expect(byId('save-forks').disabled).toBeTrue();
  });

  it('shows the danger at once, and the rest to who asks', async () => {
    await render();
    await choose('c2');
    for (const [id, lines] of [
      ['forks-protects', PLAN.protects],
      ['forks-exposes', PLAN.doesNotProtect],
    ] as const) {
      for (const line of lines) expect(byId(id).textContent).toContain(line);
      for (const line of lines) expect(inView(element())).not.toContain(line);
    }
    expect(inView(byId('forks-danger'))).toBe(
      'Anybody who opens a pull request runs their own code on second ' +
        'Whoever gets out of an instance reaches everything on second, keys included. ' +
        'What Flui does not protect from (2)',
    );
    expect(inView(byId('forks-found'))).toBe('The application billing runs there.');
    expect(inView(byId('forks-needs'))).toBe('Turn on a setting of GitHub. Details');
    expect(byId('forks-moved')).toBeNull();
    expect(inView(element())).toContain('in my name, knowing it could reach the rest');
    expect(byId('save-forks').disabled).toBeTrue();
    expect(text()).not.toMatch(/\b(safe|isolated)\b/i);
  });

  it('tells what stays on the cluster they run on now from what is found on the new one', async () => {
    const found = [
      'It keeps a key. Whoever gets it can use it.',
      'They run elsewhere now. They end.',
    ];
    previews.planForks.and.resolveTo({ ...PLAN, found });
    previews.read.and.resolveTo(testPreviews({ forks: { ...FORKS, clusterId: 'c7' } }));
    await render();
    await choose('c2');
    expect(inView(byId('forks-found'))).toBe('It keeps a key. Details');
    expect(inView(byId('forks-moved'))).toBe('They run elsewhere now. Details');
    expect(byId('forks-found').querySelector('details')!.textContent).not.toContain(
      'keeps a key.\n',
    );
  });

  it('allows them on that cluster once it is agreed', async () => {
    await render();
    await choose('c2');
    await press('agree-forks');
    await press('save-forks');
    expect(previews.allowForks).toHaveBeenCalledOnceWith(
      { projectId: 'p1', id: 's1' },
      { clusterId: 'c2', delivery: 'push' },
    );
    expect(navigate).toHaveBeenCalledWith(
      jasmine.anything(),
      jasmine.objectContaining({ replaceUrl: true }),
    );
  });

  it('asks to agree again for another cluster', async () => {
    await render();
    await choose('c2');
    await press('agree-forks');
    await choose('');
    expect(byId('agree-forks')).toBeNull();
    await choose('c2');
    expect(byId<HTMLInputElement>('agree-forks').checked).toBeFalse();
  });

  it('cannot be agreed to while something stands in the way', async () => {
    previews.planForks.and.resolveTo({
      ...PLAN,
      blocked: [{ code: 'X', message: 'That cluster is not ready.' }],
    });
    await render();
    await choose('c2');
    expect(byId('forks-blocked').textContent).toContain('That cluster is not ready.');
    expect(byId('agree-forks')).toBeNull();
    expect(byId('save-forks').disabled).toBeTrue();
  });

  it('saves nothing when somebody changed it meanwhile', async () => {
    await render();
    await choose('c2');
    await press('agree-forks');
    previews.read.and.resolveTo(testPreviews({ forks: FORKS }));
    await press('save-forks');
    expect(byId('forks-overtaken')).not.toBeNull();
    expect(previews.allowForks).not.toHaveBeenCalled();
  });

  it('stays to show the pull request somebody has to merge', async () => {
    const url = 'https://github.com/acme/api/pull/7';
    previews.allowForks.and.resolveTo({
      ...testPreviews({ forks: FORKS }),
      changed: [{ component: 'api', pullRequestUrl: url, left: [] }],
    });
    await render();
    await choose('c2');
    await press('agree-forks');
    await press('save-forks');
    expect(element().querySelector(`a[href="${url}"]`)).not.toBeNull();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('gives the reason of a refusal', async () => {
    previews.allowForks.and.rejectWith(
      new HttpErrorResponse({ status: 409, error: { message: 'Not on that cluster.' } }),
    );
    await render();
    await choose('c2');
    await press('agree-forks');
    await press('save-forks');
    expect(byId('forks-error').textContent).toContain('Not on that cluster.');
  });

  it('decides nothing while names are hidden', async () => {
    masked.set(true);
    await render();
    expect(text()).toContain('Mask mode is on');
    expect(byId('save-forks')).toBeNull();
  });

  it('is not still checking once the cluster is taken back', async () => {
    previews.planForks.and.returnValue(new Promise(() => undefined));
    await render();
    await choose('c2');
    const { store } = fixture.componentInstance as unknown as {
      store: { planning(): boolean };
    };
    expect(store.planning()).toBeTrue();
    await choose('');
    expect(store.planning()).toBeFalse();
  });
});
