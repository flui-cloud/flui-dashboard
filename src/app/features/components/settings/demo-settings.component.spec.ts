import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { InfrastructureClustersService } from '../../../core/api/api/infrastructureClusters.service';
import { PermissionService } from '../../../core/services/permission.service';
import { ConfirmService } from '../../../ui/overlays/confirm';
import { SandboxSettings, SandboxSettingsService } from '../../service/sandbox-settings.service';
import { DemoSettingsComponent, sourceLabel } from './demo-settings.component';

const settings = (over: Partial<SandboxSettings> = {}): SandboxSettings => ({
  enabled: true,
  acceptingClaims: false,
  acceptingClaimsSource: 'set',
  clusterId: 'c-old',
  clusterName: 'demo-cluster-2',
  clusterStatus: 'ready',
  clusterSource: 'environment',
  maxSlots: 6,
  maxSlotsSource: 'environment',
  claimedAreas: 0,
  updatedAt: null,
  ...over,
});

describe('DemoSettingsComponent', () => {
  const build = (perms: string[], current = settings(), confirmed = true) => {
    const service = {
      get: jasmine.createSpy('get').and.returnValue(of(current)),
      update: jasmine
        .createSpy('update')
        .and.callFake((change: Partial<SandboxSettings>) => of({ ...current, ...change })),
      setCluster: jasmine
        .createSpy('setCluster')
        .and.returnValue(
          of(settings({ clusterId: 'c-new', clusterName: 'sbx-contabo', clusterSource: 'set' })),
        ),
    };
    const clusters = {
      clustersControllerListClusters: jasmine.createSpy('list').and.returnValue(
        of([
          { id: 'c-ctl', name: 'control-cluster', status: 'ready', clusterType: 'control' },
          { id: 'c-old', name: 'demo-cluster-2', status: 'ready', clusterType: 'workload' },
          { id: 'c-new', name: 'sbx-contabo', status: 'ready', clusterType: 'workload' },
          { id: 'c-half', name: 'half', status: 'creating', clusterType: 'workload' },
        ]),
      ),
    };
    TestBed.configureTestingModule({
      imports: [DemoSettingsComponent],
      providers: [
        { provide: SandboxSettingsService, useValue: service },
        { provide: InfrastructureClustersService, useValue: clusters },
        { provide: PermissionService, useValue: { can: (key: string) => perms.includes(key) } },
        { provide: ConfirmService, useValue: { confirm: async () => confirmed } },
      ],
    });
    const fixture = TestBed.createComponent(DemoSettingsComponent);
    fixture.detectChanges();
    return { fixture, service, clusters, el: fixture.nativeElement as HTMLElement };
  };

  it('says the demo is paused, how many areas, which cluster, and where each value comes from', () => {
    const { el } = build([]);
    const text = el.querySelector('[data-testid="demo-settings"]')?.textContent ?? '';
    expect(text).toContain('Paused');
    expect(text).toContain('set here');
    expect(el.querySelector('[data-testid="demo-slots"]')?.textContent).toContain(
      'At most 6, 0 held now',
    );
    expect(el.querySelector('[data-testid="demo-cluster"]')?.textContent).toContain(
      'demo-cluster-2',
    );
    expect(text).toContain('only people you invited can start deploying');
    expect(el.querySelector('[data-testid="demo-cluster-gone"]')).toBeNull();
  });

  it("says when the guests' cluster no longer exists", () => {
    const { el } = build([], settings({ acceptingClaims: true, clusterStatus: 'deleted' }));
    expect(el.querySelector('[data-testid="demo-cluster-gone"]')?.textContent).toContain(
      'This cluster no longer exists: no guest can get an area',
    );
  });

  it('offers no change to someone who may only read', () => {
    const { el, clusters } = build([]);
    expect(el.querySelector('[data-testid="demo-pause-toggle"]')).toBeNull();
    expect(el.querySelector('[data-testid="demo-slots-input"]')).toBeNull();
    expect(el.querySelector('[data-testid="demo-cluster-select"]')).toBeNull();
    expect(clusters.clustersControllerListClusters).not.toHaveBeenCalled();
  });

  it('resumes the demo and saves a number of areas', () => {
    const { el, fixture, service } = build(['sandbox:operate']);
    (el.querySelector('[data-testid="demo-pause-toggle"]') as HTMLButtonElement).click();
    expect(service.update).toHaveBeenCalledWith({ acceptingClaims: true });
    fixture.componentInstance.slotsForm.setValue({ maxSlots: 0 });
    fixture.componentInstance.saveSlots();
    expect(service.update).toHaveBeenCalledWith({ maxSlots: 0 });
    expect(el.querySelector('[data-testid="demo-cluster-select"]')).toBeNull();
  });

  it('moves new areas to a ready cluster after asking, forcing only when guests hold areas', async () => {
    const { fixture, service } = build(
      ['sandbox:operate', 'cluster:manage'],
      settings({ claimedAreas: 2 }),
    );
    fixture.detectChanges();
    const options = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll(
        '[data-testid="demo-cluster-select"] option',
      ),
    ).map((o) => o.textContent?.trim());
    expect(options).toEqual(['demo-cluster-2', 'sbx-contabo']);
    fixture.componentInstance.clusterForm.setValue({ clusterId: 'c-new' });
    await fixture.componentInstance.moveCluster(settings({ claimedAreas: 2 }));
    expect(service.setCluster).toHaveBeenCalledWith('c-new', true);
  });

  it('names the source of a value', () => {
    expect(sourceLabel('set')).toBe('set here');
    expect(sourceLabel('environment')).toBe('from the environment');
  });
});
