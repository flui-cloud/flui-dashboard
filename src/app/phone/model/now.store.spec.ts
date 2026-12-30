import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ApplicationTrafficService } from '../../core/api/api/applicationTraffic.service';
import { SandboxService } from '../../core/services/sandbox.service';
import { AppGroupView } from '../../features/model/application.models';
import { InstallationNow } from '../../features/model/installation-now.models';
import { ApplicationService } from '../../features/service/application.service';
import { ClusterService } from '../../features/service/cluster.service';
import { FleetReadState, FleetService } from '../../features/service/fleet.service';
import { InstallationNowService } from '../../features/service/installation-now.service';
import { OpenProblems } from '../../features/service/problem-page';
import { ProjectsService } from '../../features/service/projects.service';
import { NowStore } from './now.store';

const app = (status = 'running') =>
  ({
    id: 'g1',
    name: 'shop',
    status,
    clusterId: 'c1',
    category: 'user',
    components: [{ id: 'a1', kind: 'APPLICATION' }],
  }) as unknown as AppGroupView;

describe('how everything is right now', () => {
  let store: NowStore;
  let loading: jasmine.Spy;
  let clusters: jasmine.Spy;
  const apps = signal<AppGroupView[]>([]);
  const unanswered = signal(0);
  const kept = signal(false);
  const projects = signal<{ id: string; name: string }[]>([]);
  const now = signal<InstallationNow | null>(null);
  const error = signal<string | null>(null);
  const refused = signal(false);
  const needs = signal<FleetReadState>('idle');
  const guest = signal(false);
  const problems = { all: signal([]), load: jasmine.createSpy('load').and.resolveTo() };

  beforeEach(() => {
    apps.set([app()]);
    unanswered.set(0);
    kept.set(false);
    projects.set([]);
    now.set(null);
    error.set(null);
    refused.set(false);
    needs.set('idle');
    guest.set(false);
    problems.load.calls.reset();
    loading = jasmine.createSpy('loadApplications').and.resolveTo();
    clusters = jasmine.createSpy('loadClusters').and.resolveTo();
    TestBed.configureTestingModule({
      providers: [
        {
          provide: ApplicationService,
          useValue: {
            applicationGroups: apps,
            listedGroups: apps,
            unanswered,
            refused: kept,
            loadApplications: loading,
          },
        },
        { provide: ClusterService, useValue: { clusters: signal([]), loadClusters: clusters } },
        {
          provide: FleetService,
          useValue: {
            needsYou: signal(null),
            needsYouState: needs,
            loadNeedsYou: async () => undefined,
          },
        },
        {
          provide: InstallationNowService,
          useValue: { now, error, refused, load: async () => undefined },
        },
        { provide: ApplicationTrafficService, useValue: {} },
        { provide: SandboxService, useValue: { guest } },
        { provide: OpenProblems, useValue: problems },
        { provide: ProjectsService, useValue: { projects, loadProjects: () => undefined } },
      ],
    });
    store = TestBed.inject(NowStore);
  });

  const allCame = () => {
    now.set({ nodes: [] } as unknown as InstallationNow);
    needs.set('ready');
  };

  it('is empty only when every cluster said it has nothing', async () => {
    expect(store.nothingYet()).toBeFalse();
    apps.set([]);
    expect(store.nothingYet()).toBeFalse();
    await store.load();
    expect(store.nothingYet()).toBeTrue();
    unanswered.set(1);
    expect(store.nothingYet()).toBeFalse();
    unanswered.set(0);
    kept.set(true);
    expect(store.nothingYet()).toBeFalse();
  });

  it('is not empty because the picked project is', async () => {
    projects.set([{ id: 'p1', name: 'Web' }]);
    store.project.set('p1');
    await store.load();
    expect(store.apps()).toEqual([]);
    expect(store.nothingYet()).toBeFalse();
    expect(store.picked()?.name).toBe('Web');
    projects.set([]);
    expect(store.picked()).toBeNull();
    expect(store.apps().length).toBe(1);
    store.project.set(null);
  });

  it('says everything is fine only when everything answered', async () => {
    await store.load();
    expect(store.sure()).toBeFalse();
    allCame();
    expect(store.sure()).toBeTrue();
    expect(store.headline().first).toBe('Everything is fine.');
  });

  it('does not when a part did not answer', async () => {
    await store.load();
    allCame();
    for (const fail of [
      () => error.set('no'),
      () => (error.set(null), needs.set('error')),
      () => (needs.set('ready'), unanswered.set(1)),
    ]) {
      fail();
      expect(store.known()).toBe('partly');
      expect(store.headline().first).toBe('Flui cannot see everything.');
    }
  });

  it('reads the clusters again every time, and goes on when they do not answer', async () => {
    clusters.and.rejectWith(new Error('no'));
    await store.load();
    await store.load();
    expect(clusters).toHaveBeenCalledTimes(2);
    expect(store.ready()).toBeTrue();
  });

  it('speaks of the apps only to whoever may not see the servers', async () => {
    guest.set(true);
    await store.load();
    expect(problems.load).not.toHaveBeenCalled();
    expect(store.sure()).toBeTrue();
    expect(store.headline().first).toBe('Your apps are fine.');
  });

  it('does not wait for ever for the causes', async () => {
    problems.load.and.returnValue(new Promise(() => undefined));
    jasmine.clock().install();
    try {
      const done = store.load();
      await Promise.resolve();
      await Promise.resolve();
      jasmine.clock().tick(2_500);
      await done;
    } finally {
      jasmine.clock().uninstall();
      problems.load.and.resolveTo();
    }
    expect(store.ready()).toBeTrue();
  });

  it('does not wait to say what is down', async () => {
    apps.set([app('failed')]);
    await store.load();
    expect(store.sure()).toBeTrue();
    expect(store.headline().first).toBe('shop is down.');
  });

  it('does not take no answer for no apps', async () => {
    apps.set([]);
    await store.load();
    expect(store.unread()).toBeFalse();
    unanswered.set(1);
    expect(store.unread()).toBeTrue();
    unanswered.set(0);
    loading.and.rejectWith(new Error('no'));
    await store.load();
    expect(store.unread()).toBeTrue();
  });
});
