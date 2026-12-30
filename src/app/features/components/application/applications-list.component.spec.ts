import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { of } from 'rxjs';
import { ApplicationsListComponent } from './applications-list.component';
import { ApplicationService } from '../../service/application.service';
import { ClusterService } from '../../service/cluster.service';
import { ProvidersService } from '../../service/providers.service';
import { ProjectsService } from '../../service/projects.service';
import { FleetCoverage, FleetReadState, FleetService } from '../../service/fleet.service';
import { ApplicationMetricsService } from '../../../core/api/api/applicationMetrics.service';
import { AskFlui } from '../../service/ask-flui.service';
import { CurrentSurfaceService } from '../../../core/services/current-surface.service';
import { SandboxService } from '../../../core/services/sandbox.service';
import { CopiedStacks } from '../../stacks/data/copied-stacks.service';
import { StackAccess } from '../../stacks/data/stack-access';
import { AppGroupView, Application } from '../../model/application.models';

const app = (id: string, over: Partial<Application> = {}): Application =>
  ({
    id,
    name: id,
    slug: `${id}-x1`,
    kind: 'APPLICATION',
    category: 'user',
    sourceType: 'docker_image',
    clusterId: 'c1',
    status: 'running',
    sourceConfig: {},
    replicas: 1,
    labels: {},
    createdAt: '2026-09-20T10:00:00Z',
    ...over,
  }) as Application;

const group = (a: Application, over: Partial<AppGroupView> = {}): AppGroupView => ({
  id: `g-${a.id}`,
  type: 'standalone' as AppGroupView['type'],
  name: a.name,
  status: a.status,
  category: a.category,
  clusterId: a.clusterId,
  createdAt: a.createdAt,
  components: [a],
  ...over,
});

const composedLabels = { 'flui.cloud/composed-component': 'db' };

describe('ApplicationsListComponent', () => {
  let fixture: ComponentFixture<ApplicationsListComponent>;
  let routeData: { list: string };
  let routeQuery: Record<string, string>;
  let navigate: jasmine.Spy;
  const listedGroups = signal<AppGroupView[]>([]);
  const marksIn = jasmine.createSpy('marksIn');
  const coverageState = signal<FleetReadState>('ready');
  const coverage = signal<FleetCoverage | null>(null);
  const groups = signal<AppGroupView[]>([]);
  const unanswered = signal(0);
  const refused = signal(false);
  const problem = signal<string | null>(null);
  const load = jasmine.createSpy('loadApplications');

  const healthy = app('web', { url: 'https://web.example.com' });
  const failed = app('broken', { status: 'failed', reconciliationError: 'image not found' });
  const db = app('store', { volumes: [] } as Partial<Application>);
  const kuma = app('kuma', { kind: 'TOOL' as Application['kind'] });
  const umami = app('umami');
  const umamiDb = app('umami-db', { imageRef: 'postgres:16', labels: composedLabels });
  const bundle = group(umami, {
    id: 'g-umami',
    type: 'composed' as AppGroupView['type'],
    primaryComponentId: umami.id,
    components: [umami, umamiDb],
  });

  async function render(list: string, query: Record<string, string> = {}) {
    routeData.list = list;
    routeQuery = query;
    fixture = TestBed.createComponent(ApplicationsListComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  beforeEach(async () => {
    routeData = { list: 'applications' };
    routeQuery = {};
    navigate = jasmine.createSpy('navigate');
    coverage.set({
      generatedAt: '',
      summary: {
        applications: 3,
        holdingData: 1,
        protected: 0,
        pending: 0,
        toVerify: 0,
        unprotected: 1,
        alarms: 1,
      },
      applications: [
        {
          applicationId: 'store',
          name: 'store',
          slug: 'store',
          kind: 'APPLICATION',
          category: 'user',
          clusterId: 'c1',
          clusterName: 'wc-1',
          holdsData: true,
          dataReasons: ['volume'],
          coverage: 'unprotected',
          reason: 'no_policy',
          alarm: true,
          policy: null,
          coveringPolicies: 0,
          lastSuccessAt: null,
          protectedUntil: null,
          protectPath: '/management/backup/policies/new?clusterId=c1&applicationId=store',
        },
      ],
    });
    listedGroups.set([group(healthy), group(failed), group(db), group(kuma), bundle]);
    unanswered.set(0);
    refused.set(false);
    problem.set(null);
    load.and.resolveTo();
    await TestBed.configureTestingModule({
      imports: [ApplicationsListComponent],
      providers: [
        {
          provide: ApplicationService,
          useValue: {
            applications: signal([healthy, failed, db, kuma, umami, umamiDb]),
            listedGroups,
            unanswered,
            refused,
            loading: signal(false),
            backgroundRefreshing: signal(false),
            errorMessage: problem,
            loadApplications: load,
          },
        },
        {
          provide: ClusterService,
          useValue: {
            clusters: signal([{ id: 'c1', name: 'wc-1', status: 'active', provider: 'hetzner' }]),
            loadClusters: jasmine.createSpy('loadClusters').and.resolveTo(),
          },
        },
        {
          provide: ProvidersService,
          useValue: { getProviderById: () => ({ displayName: 'Hetzner' }) },
        },
        {
          provide: ProjectsService,
          useValue: { projects: signal([]), loadProjects: jasmine.createSpy('loadProjects') },
        },
        {
          provide: FleetService,
          useValue: {
            coverage,
            coverageState,
            loadCoverage: jasmine.createSpy('loadCoverage').and.resolveTo(),
          },
        },
        {
          provide: ApplicationMetricsService,
          useValue: {
            applicationMetricsControllerGetClusterAppsMetrics: () =>
              of({
                cluster_id: 'c1',
                queried_at: '',
                applications: [
                  {
                    app_id: 'web',
                    cpu: { utilization_percent: 12 },
                    memory: { utilization_percent: 40 },
                    status: { replicas_ready: 1, replicas_desired: 1 },
                  },
                ],
              }),
          },
        },
        { provide: CopiedStacks, useValue: { marksIn } },
        { provide: StackAccess, useValue: { mayCreate: signal(false), mayImport: signal(false) } },
        { provide: CurrentSurfaceService, useValue: { set: () => undefined } },
        {
          provide: AskFlui,
          useValue: {
            ready: signal(true),
            unable: signal(false),
            busy: signal(false),
            asked: signal(0),
          },
        },
        {
          provide: SandboxService,
          useValue: {
            whyFor: () => '',
            visitor: signal(false),
            inSandbox: signal(false),
            hasArea: signal(false),
          },
        },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              get data() {
                return routeData;
              },
              get queryParamMap() {
                return convertToParamMap(routeQuery);
              },
            },
          },
        },
        { provide: Router, useValue: { navigate } },
      ],
    }).compileComponents();

    await render('applications');
  });

  const rowIds = () =>
    Array.from(fixture.nativeElement.querySelectorAll('[data-testid^="app-row-g-"]')).map((el) =>
      (el as HTMLElement).getAttribute('data-testid'),
    );
  const text = () => (fixture.nativeElement.textContent ?? '') as string;

  it('lists the failed app first with its reason, and says how many apps on how many clusters', () => {
    expect(rowIds()[0]).toBe('app-row-g-broken');
    expect(text()).toContain('Failed · image not found');
    expect(
      fixture.nativeElement.querySelector('[data-testid="apps-summary"]').textContent,
    ).toContain('5 applications on 1 cluster');
  });

  it('shows ready replicas from the readings and the endpoint as a link', () => {
    const web = fixture.nativeElement.querySelector('[data-testid="app-row-g-web"]');
    expect(web.querySelector('[data-testid="app-row-ready"]').textContent.trim()).toBe('1 / 1');
    expect(web.querySelector('[data-testid="app-row-endpoint"]').getAttribute('href')).toBe(
      'https://web.example.com',
    );
    expect(web.querySelector('[data-testid="app-row-origin"]').textContent.trim()).toBe('Image');
  });

  it('cuts the list to what needs attention and to apps without backup', () => {
    fixture.nativeElement.querySelector('[data-testid="apps-view-attention"]').click();
    fixture.detectChanges();
    expect(rowIds()).toEqual(['app-row-g-broken']);

    const noBackup = fixture.nativeElement.querySelector('[data-testid="apps-view-no_backup"]');
    expect(noBackup.textContent).toContain('1');
    noBackup.click();
    fixture.detectChanges();
    expect(rowIds()).toEqual(['app-row-g-store']);
    expect(text()).toContain('No backup');
  });

  it('leaves the backup column at a dash when the backup read did not answer', () => {
    coverageState.set('error');
    fixture.detectChanges();
    const cells = Array.from(
      fixture.nativeElement.querySelectorAll('[data-testid="app-row-backup"]'),
    ).map((el) => (el as HTMLElement).textContent?.trim());
    expect(cells.every((c) => c === '—')).toBeTrue();
    coverageState.set('ready');
  });

  it('marks tools and narrows to them from the Tools chip or the old tools address', async () => {
    expect(
      fixture.nativeElement.querySelector(
        '[data-testid="app-row-g-kuma"] [data-testid="app-row-tool"]',
      ),
    ).not.toBeNull();
    fixture.nativeElement.querySelector('[data-testid="apps-type-tool"]').click();
    fixture.detectChanges();
    expect(rowIds()).toEqual(['app-row-g-kuma']);

    await render('applications', { type: 'tool' });
    expect(rowIds()).toEqual(['app-row-g-kuma']);
  });

  it('keeps the bundle in Applications and lists its data store in Data, linked to the bundle', async () => {
    expect(rowIds()).toContain('app-row-g-umami');

    await render('data');
    const row = fixture.nativeElement.querySelector('[data-testid="app-row-umami-db"]');
    expect(row).not.toBeNull();
    expect(rowIds()).toEqual([]);
    expect(row.querySelector('[data-testid="app-row-part-of"]').textContent).toContain('umami');
    expect(
      fixture.nativeElement.querySelector('[data-testid="apps-summary"]').textContent,
    ).toContain('1 data store on 1 cluster');

    row.click();
    expect(navigate).toHaveBeenCalledWith(['/apps/applications', 'umami-db']);
    row.querySelector('[data-testid="app-row-part-of"] button').click();
    expect(navigate).toHaveBeenCalledWith(['/apps/recap', 'g-umami'], {
      queryParams: { from: 'data' },
    });
  });

  it('offers the same Add menu on every list but System', async () => {
    expect(fixture.nativeElement.querySelector('[data-testid="add-workload"]')).not.toBeNull();
    await render('system');
    expect(fixture.nativeElement.querySelector('[data-testid="add-workload"]')).toBeNull();
  });

  describe('a saved stack', () => {
    const stack = group(healthy, {
      id: 's1',
      stackId: 's1',
      name: 'Shop',
      projectId: 'p1',
      type: 'composed' as AppGroupView['type'],
      primaryComponentId: healthy.id,
      components: [healthy, umami, umamiDb],
      units: [group(healthy), bundle],
    });
    const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';
    const rows = () =>
      Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('tbody tr'));

    beforeEach(() => {
      marksIn.calls.reset();
      marksIn.and.resolveTo(new Map());
      listedGroups.set([stack, group(kuma)]);
    });

    it('says that it was made with data of another, asking once for each project', async () => {
      marksIn.and.resolveTo(
        new Map([['s1', { tone: 'error', label: 'Real data, not anonymized' }]]),
      );
      await render('applications');
      expect(marksIn).toHaveBeenCalledOnceWith(['p1']);
      const marks = fixture.nativeElement.querySelectorAll('[data-testid="app-row-real-data"]');
      expect(marks).toHaveSize(1);
      expect(marks[0].textContent).toContain('Real data, not anonymized');
    });

    it('is one row that says it is a stack, with its components behind a button', async () => {
      await render('applications');
      expect(rows()).toHaveSize(2);
      expect(text()).toContain('Stack · 2 components');
      const toggle = fixture.nativeElement.querySelector('[data-testid="app-row-toggle"]');
      expect(toggle.getAttribute('aria-expanded')).toBe('false');
      toggle.click();
      fixture.detectChanges();
      expect(rows()).toHaveSize(4);
      expect(text()).toContain('umami');
    });

    it('opens on its own page, and its components on theirs', async () => {
      await render('applications');
      fixture.componentInstance.openRecap('s1');
      expect(navigate).toHaveBeenCalledWith(['/apps/stacks', 's1'], {
        queryParams: { project: 'p1' },
      });
      fixture.componentInstance.openRecap('g-umami');
      expect(navigate).toHaveBeenCalledWith(['/apps/recap', 'g-umami'], {
        queryParams: { from: 'applications' },
      });
    });
  });

  const introduction = () => fixture.nativeElement.querySelector('[data-testid="introduction"]');

  it('introduces the section only while there is nothing in it', async () => {
    expect(introduction()).toBeNull();
    listedGroups.set([]);
    await render('data');
    expect(introduction().textContent).toContain('Managed databases');
    expect(introduction().querySelector('[data-testid="add-workload"]').textContent).toContain(
      'Add a data store',
    );
    await render('system');
    expect(introduction()).toBeNull();
  });

  it('does not take a cluster that did not answer for an empty section', async () => {
    listedGroups.set([]);
    unanswered.set(1);
    await render('applications');
    expect(introduction()).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Not every cluster answered');
  });

  it('does not take what this person may not see for an empty section', async () => {
    listedGroups.set([]);
    refused.set(true);
    await render('applications');
    expect(introduction()).toBeNull();
    expect(text()).toContain('Nothing you can see here');
  });

  it('keeps the introduction away while it looks again after a failure', async () => {
    listedGroups.set([]);
    load.and.callFake(async () => problem.set('The API is away'));
    await render('applications');
    expect(introduction()).toBeNull();
    expect(text()).toContain('The API is away');

    let answer!: () => void;
    load.and.callFake(() => {
      problem.set(null);
      return new Promise<void>((resolve) => (answer = resolve));
    });
    const again = fixture.componentInstance.refreshApplications();
    fixture.detectChanges();
    expect(introduction()).toBeNull();
    answer();
    await again;
    fixture.detectChanges();
    expect(introduction()).not.toBeNull();
  });

  it('can look again from the introduction', async () => {
    listedGroups.set([]);
    await render('applications');
    load.calls.reset();
    fixture.nativeElement.querySelector('[data-testid="look-again"]').click();
    expect(load).toHaveBeenCalledTimes(1);
  });
});
