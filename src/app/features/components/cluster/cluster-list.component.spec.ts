import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { CurrentSurfaceService } from '../../../core/services/current-surface.service';
import { PermissionService } from '../../../core/services/permission.service';
import { SandboxService } from '../../../core/services/sandbox.service';
import { ClusterInfo } from '../../model/cluster.models';
import { AskFlui } from '../../service/ask-flui.service';
import { ClusterService } from '../../service/cluster.service';
import { ProvidersService } from '../../service/providers.service';
import { ClusterListComponent } from './cluster-list.component';

describe('the clusters, before there is one', () => {
  const clusters = signal<ClusterInfo[]>([]);
  const problem = signal<string | null>(null);
  const load = jasmine.createSpy('loadClusters');

  beforeEach(() => {
    clusters.set([]);
    problem.set(null);
    load.calls.reset();
    load.and.resolveTo();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: ClusterService,
          useValue: {
            clusters,
            listIsLoading: signal(false),
            deletionProgress: signal(null),
            listErrorMessage: problem,
            loadClusters: load,
          },
        },
        {
          provide: ProvidersService,
          useValue: {
            loadProviders: () => undefined,
            getProviderById: () => undefined,
            availableProviders: signal([]),
          },
        },
        { provide: CurrentSurfaceService, useValue: { set: () => undefined } },
        {
          provide: PermissionService,
          useValue: { can: () => true, isSectionReadOnly: () => false },
        },
        {
          provide: SandboxService,
          useValue: {
            visitor: signal(false),
            inSandbox: signal(false),
            whyFor: () => '',
            levelOf: () => 'full',
          },
        },
        {
          provide: AskFlui,
          useValue: {
            ready: signal(true),
            unable: signal(false),
            busy: signal(false),
            asked: signal(0),
          },
        },
      ],
    });
  });

  async function show() {
    const fixture = TestBed.createComponent(ClusterListComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    const find = (id: string) => host.querySelector<HTMLElement>(`[data-testid="${id}"]`);
    return { fixture, host, find };
  }

  it('introduces the section, offers the first one and can look again', async () => {
    const { find } = await show();
    expect(find('introduction')).not.toBeNull();
    expect(find('cluster-create')).not.toBeNull();
    load.calls.reset();
    find('look-again')!.click();
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('keeps the introduction away while it looks again after a failure', async () => {
    load.and.callFake(async () => {
      problem.set('The API is away');
      throw new Error('away');
    });
    const { fixture, host, find } = await show();
    expect(find('introduction')).toBeNull();
    expect(host.textContent).toContain('The API is away');

    let answer!: () => void;
    load.and.callFake(() => {
      problem.set(null);
      return new Promise<void>((resolve) => (answer = resolve));
    });
    const again = fixture.componentInstance.refreshClusters();
    fixture.detectChanges();
    expect(find('introduction')).toBeNull();
    answer();
    await again;
    fixture.detectChanges();
    expect(find('introduction')).not.toBeNull();
  });
});
