import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { MaskModeService } from '../../../core/services/mask-mode.service';
import { PermissionService } from '../../../core/services/permission.service';
import { SandboxService } from '../../../core/services/sandbox.service';
import { ClusterService } from '../../service/cluster.service';
import { IamService } from '../../service/iam.service';
import { CopiesService, Instance } from '../data/copies.service';
import { Previews, PreviewsService } from '../data/previews.service';
import { StackAccess } from '../data/stack-access';
import { StackPageStore } from '../data/stack-page.store';
import { inView } from '../testing/in-view';
import { answered, testInstance } from '../testing/copy-fixture';
import { OFF, testPreviews, testPullRequest } from '../testing/previews-fixture';
import { testStack } from '../testing/stack-fixture';
import { StackPreviewsTab } from './stack-previews-tab';

interface Who {
  mayChange?: boolean;
  mayCopy?: boolean;
  sandbox?: boolean;
  masked?: boolean;
  admin?: boolean;
  clusters?: object[];
  instances?: () => Promise<Instance[]>;
}

describe('the previews of a stack', () => {
  let fixture: ComponentFixture<StackPreviewsTab>;
  let previews: jasmine.SpyObj<PreviewsService>;
  const element = () => fixture.nativeElement as HTMLElement;
  const text = () => (element().textContent ?? '').replace(/\s+/g, ' ');
  const byId = (id: string) => element().querySelector<HTMLElement>(`[data-testid="${id}"]`);

  async function render(answer: () => Promise<Previews>, who: Who = {}): Promise<void> {
    previews = jasmine.createSpyObj<PreviewsService>('PreviewsService', [
      'read',
      'ask',
      'stopForks',
    ]);
    previews.read.and.callFake(answer);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: PreviewsService, useValue: previews },
        { provide: CopiesService, useValue: { instances: who.instances ?? (async () => []) } },
        { provide: StackPageStore, useValue: { stack: signal(testStack()) } },
        {
          provide: StackAccess,
          useValue: {
            mayChange: () => who.mayChange ?? true,
            mayCopyThis: () => who.mayCopy ?? true,
          },
        },
        { provide: SandboxService, useValue: { inSandbox: () => !!who.sandbox } },
        { provide: MaskModeService, useValue: { enabled: signal(!!who.masked) } },
        { provide: AuthService, useValue: { currentUser: signal({ userId: 'me' }) } },
        { provide: PermissionService, useValue: { can: () => false, isAdmin: () => !!who.admin } },
        {
          provide: IamService,
          useValue: { users: signal([{ id: 'ada', displayName: 'Ada' }]), loadUsers: () => null },
        },
        { provide: ClusterService, useValue: { clusters: signal(who.clusters ?? []) } },
      ],
    });
    fixture = TestBed.createComponent(StackPreviewsTab);
    fixture.detectChanges();
    await answered(fixture);
  }

  it('says in one line what they are while they are off, with one thing to do', async () => {
    await render(async () => OFF);
    expect(text()).toContain('a temporary copy of this stack for each pull request');
    expect(byId('change-previews')?.textContent).toContain('Set up previews');
    expect(byId('ask-preview')).toBeNull();
    expect(byId('preview-component')).toBeNull();
  });

  it('says how long a removal waits, and when each instance goes', async () => {
    await render(async () =>
      testPreviews({
        removeAfterHours: 24,
        onForcePush: 'recreate',
        pullRequests: [
          testPullRequest({
            state: 'closed',
            goesAwayAt: new Date(Date.now() + 5.5 * 3_600_000).toISOString(),
          }),
        ],
      }),
    );
    expect(byId('preview-rules')!.textContent).toContain('Removed after 1 day');
    expect(byId('preview-rules')!.textContent).toContain('Its data is lost');
    expect(byId('preview-goes')!.textContent).toContain('Goes away in 5 hours');
  });

  it('says which go without a backup, only while backups are on', async () => {
    await render(async () => testPreviews({ lastBackup: true }));
    expect(text()).toContain('one that never became ready');
    expect(inView(element())).toContain('Some go without a backup');
    expect(inView(element())).not.toContain('one that never became ready');
    TestBed.resetTestingModule();
    await render(async () => testPreviews());
    expect(text()).not.toContain('without a backup');
  });

  it('gives the reasons when no component can be set up', async () => {
    await render(async () => ({ ...OFF, components: [OFF.components[1]] }));
    expect(text()).toContain('It comes from the catalog.');
    expect(inView(element())).not.toContain('It comes from the catalog.');
    expect(text()).toContain('Not possible');
  });

  it('shows what is on, in whose name, and what stands in the way', async () => {
    await render(async () => testPreviews({ actsAs: 'ada', problem: 'GitHub does not answer.' }));
    expect(byId('previews-problem')?.textContent).toContain('GitHub does not answer.');
    expect(text()).toContain('Done in the name of Ada.');
  });

  it('says that it is in the name of who is looking', async () => {
    await render(async () => testPreviews());
    expect(text()).toContain('Done in your name.');
  });

  it('lists the pull requests with GitHub, the instance and what to do, closed ones aside', async () => {
    await render(async () =>
      testPreviews({
        pullRequests: [
          testPullRequest(),
          testPullRequest({
            number: 13,
            state: 'stopped',
            note: 'The build failed.',
            instanceId: null,
          }),
          testPullRequest({ number: 9, state: 'closed', instanceId: null }),
        ],
      }),
    );
    const rows = element().querySelectorAll('[data-testid="preview-row"]');
    expect(rows).toHaveSize(2);
    expect(rows[0].querySelector('a')?.href).toBe('https://github.com/acme/api/pull/12');
    expect(rows[0].textContent).toContain('4f1c2e9');
    expect(
      rows[0].querySelector('[aria-label="Open the instance of acme/api #12"]'),
    ).not.toBeNull();
    expect(rows[1].textContent).toContain('The build failed.');
    expect(inView(rows[1])).not.toContain('The build failed.');
    expect(rows[1].querySelector('button')?.textContent).toContain('Try again');
    expect(text()).toContain('Show closed');
  });

  describe('whose instance has data in doubt', () => {
    const row = () => byId('preview-row')!;
    const inDialog = <T extends HTMLElement>(id: string) =>
      document.querySelector<T>(`.cdk-overlay-container [data-testid="${id}"]`);
    const doubtful = async () => [testInstance({ state: 'needs_check' })];

    it('says so, and runs the last commit only once somebody says it is good', async () => {
      const waits = testPullRequest({ state: 'waiting', note: 'Its data may be half changed.' });
      await render(async () => testPreviews({ pullRequests: [waits] }), { instances: doubtful });
      expect(inView(row())).toContain('Data needs a check');
      previews.ask.and.resolveTo({ ...waits, state: 'building', note: null });
      row().querySelector('button')!.click();
      await answered(fixture);
      const send = inDialog<HTMLButtonElement>('send-preview')!;
      send.click();
      expect(previews.ask).not.toHaveBeenCalled();
      inDialog('data-checked')!.click();
      await answered(fixture);
      send.click();
      await answered(fixture);
      expect(previews.ask).toHaveBeenCalledOnceWith(
        { projectId: 'p1', id: 's1' },
        { number: 12, dataChecked: true },
      );
    });

    it('has nothing to press while the last commit is built', async () => {
      const pullRequests = [testPullRequest({ state: 'building' })];
      await render(async () => testPreviews({ pullRequests }), { instances: doubtful });
      expect(row().textContent).toContain('Being built');
      expect(row().querySelector('button')).toBeNull();
    });

    it('is as any other when the instances cannot be read', async () => {
      const pullRequests = [testPullRequest({ state: 'waiting' })];
      const instances = async () => Promise.reject(new HttpErrorResponse({ status: 500 }));
      await render(async () => testPreviews({ pullRequests }), { instances });
      expect(row().textContent).toContain('Waiting');
      expect(row().querySelector('button')).toBeNull();
    });
  });

  it('previews one by its number even with everything off, once a repository is set up', async () => {
    await render(async () => ({ ...OFF, components: testPreviews().components }));
    expect(byId('ask-preview')).not.toBeNull();
    expect(text()).toContain('Preview one by its number.');
  });

  it('says that nothing is previewed while the workflow is still to be merged', async () => {
    await render(async () => testPreviews({ components: OFF.components }));
    expect(text()).toContain('Set up a repository of this stack first');
    expect(byId('ask-preview')).toBeNull();
  });

  it('only reads for somebody who may not change it', async () => {
    await render(
      async () => testPreviews({ pullRequests: [testPullRequest({ state: 'stopped' })] }),
      { mayChange: false, mayCopy: false },
    );
    expect(byId('change-previews')).toBeNull();
    expect(byId('ask-preview')).toBeNull();
    expect(text()).not.toContain('Try again');
    expect(text()).toContain('Stopped');
  });

  it('explains an API that has none', async () => {
    await render(async () => {
      throw new HttpErrorResponse({ status: 404, error: { message: 'Cannot GET /x' } });
    });
    expect(text()).toContain('cannot preview pull requests yet');
    expect(text()).not.toContain('Could not load');
  });

  it('asks nothing in a trial area', async () => {
    await render(async () => OFF, { sandbox: true });
    expect(previews.read).not.toHaveBeenCalled();
    expect(text()).toContain('No previews here');
  });

  it('has no links to GitHub while names are hidden', async () => {
    await render(async () => testPreviews({ pullRequests: [testPullRequest()] }), { masked: true });
    expect(element().querySelector('a[href*="github.com"]')).toBeNull();
    expect(byId('ask-preview')).toBeNull();
  });

  describe('pull requests from forks', () => {
    const cluster = (id: string, clusterType = 'workload') => ({
      id,
      clusterType,
      name: `cluster ${id}`,
      status: 'active',
    });
    const CLUSTERS = [cluster('c1'), cluster('c2')];
    const ON = { forks: { clusterId: 'c2', by: 'ada', at: '2026-12-27T10:00:00Z' } };

    it('are off, and only an administrator can allow them', async () => {
      await render(async () => testPreviews(), { clusters: CLUSTERS });
      expect(byId('fork-previews')?.textContent).toContain('Off');
      expect(byId('forks-need-admin')).not.toBeNull();
      expect(byId('allow-forks')).toBeNull();
      expect(byId('stop-forks')).toBeNull();
    });

    it('are for an administrator to allow on a page of their own', async () => {
      await render(async () => testPreviews(), { clusters: CLUSTERS, admin: true });
      expect(byId('allow-forks')?.getAttribute('href')).toContain('/fork-previews');
      expect(byId('forks-need-admin')).toBeNull();
    });

    it('have no button while they could run nowhere', async () => {
      const clusters = [cluster('c1'), cluster('c9', 'control')];
      await render(async () => testPreviews(), { clusters, admin: true });
      expect(byId('forks-missing')?.textContent).toContain('another cluster');
      expect(byId('allow-forks')).toBeNull();
    });

    it('have no button before a component is set up', async () => {
      const now = testPreviews({ components: OFF.components });
      await render(async () => now, { clusters: CLUSTERS, admin: true });
      expect(byId('forks-missing')?.textContent).toContain('Set up previews for a component');
      expect(byId('allow-forks')).toBeNull();
    });

    it('say where they run, who allowed them and when', async () => {
      await render(async () => testPreviews(ON), { clusters: CLUSTERS });
      const said = byId('fork-previews')?.textContent ?? '';
      expect(said).toContain('cluster c2');
      expect(said).toContain('Allowed by Ada on');
      expect(byId('allow-forks')).toBeNull();
      expect(byId('stop-forks')).not.toBeNull();
    });

    it('cannot be stopped by who may only read', async () => {
      await render(async () => testPreviews(ON), { mayChange: false });
      expect(byId('fork-previews')?.textContent).toContain('a cluster you may not see');
      expect(byId('stop-forks')).toBeNull();
    });

    it('are told apart in the list', async () => {
      await render(async () =>
        testPreviews({
          ...ON,
          pullRequests: [
            testPullRequest({ fork: true, instanceId: null }),
            testPullRequest({ number: 13 }),
          ],
        }),
      );
      expect(text().match(/From a fork/g)?.length).toBe(1);
    });

    it('are never built by an older Flui', async () => {
      await render(async () => testPreviews({ forks: undefined }), { admin: true });
      expect(byId('fork-previews')).toBeNull();
      expect(byId('forks')?.textContent).toContain('never built');
    });

    it('leave their instances after a closed pull request when previews remove none', async () => {
      await render(async () => testPreviews({ ...ON, remove: false }), { clusters: CLUSTERS });
      byId('stop-forks')!.click();
      await answered(fixture);
      const there = document.querySelector('.cdk-overlay-container [data-testid="forks-there"]');
      expect(there?.textContent).toContain('until they end');
      expect(there?.textContent).not.toContain('closed');
    });

    it('are stopped after saying what stays', async () => {
      const PR = 'https://github.com/acme/api/pull/7';
      await render(async () => testPreviews(ON), { clusters: CLUSTERS });
      previews.stopForks.and.resolveTo({
        ...testPreviews(),
        changed: [{ component: 'api', pullRequestUrl: PR, left: [] }],
      });
      byId('stop-forks')!.click();
      await answered(fixture);
      const inDialog = (id: string) =>
        document.querySelector<HTMLElement>(`.cdk-overlay-container [data-testid="${id}"]`);
      expect(inDialog('forks-there')?.textContent).toContain('until their pull request is closed');
      inDialog('confirm-stop-forks')!.click();
      await answered(fixture);
      expect(previews.stopForks).toHaveBeenCalledOnceWith({ projectId: 'p1', id: 's1' }, 'push');
      expect(document.querySelector(`.cdk-overlay-container a[href="${PR}"]`)).not.toBeNull();
      expect(byId('fork-previews')?.textContent).toContain('Off');
    });
  });
});
