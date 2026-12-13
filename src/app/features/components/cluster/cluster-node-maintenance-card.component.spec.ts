import { TestBed } from '@angular/core/testing';
import { LOCALE_ID } from '@angular/core';
import { formatDate } from '@angular/common';
import { of } from 'rxjs';
import { provideRouter } from '@angular/router';
import { NodeMaintenanceService, NodeMaintenanceView } from '../../service/node-maintenance.service';
import { PermissionService } from '../../../core/services/permission.service';
import { ClusterNodeMaintenanceCardComponent } from './cluster-node-maintenance-card.component';

const view: NodeMaintenanceView = {
  securityUpdates: 'on',
  nextWindow: null,
  nodes: [
    {
      name: 'master-0',
      securityUpdates: true,
      rebootRequired: true,
      waitingSince: '2026-12-01T08:00:00Z',
      packages: 3,
      lastBoot: '2026-11-20T08:00:00Z',
      memoryProtection: 'restart',
      marked: false,
      schedulable: true,
    },
    {
      name: 'worker-1',
      securityUpdates: null,
      rebootRequired: null,
      waitingSince: null,
      packages: null,
      lastBoot: null,
      marked: false,
      schedulable: true,
    },
  ],
};

describe('ClusterNodeMaintenanceCardComponent', () => {
  const setSecurityUpdates = jasmine
    .createSpy('setSecurityUpdates')
    .and.returnValue(of({ ...view, securityUpdates: 'off' }));

  function render(): HTMLElement {
    TestBed.configureTestingModule({
      imports: [ClusterNodeMaintenanceCardComponent],
      providers: [
        { provide: NodeMaintenanceService, useValue: { get: () => of(view), setSecurityUpdates } },
        { provide: PermissionService, useValue: { can: () => true, load: () => undefined } },
        provideRouter([]),
      ],
    });
    const fixture = TestBed.createComponent(ClusterNodeMaintenanceCardComponent);
    fixture.componentRef.setInput('clusterId', 'c1');
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('shows what each node reports, and never calls a silent node up to date', () => {
    const el = render();
    const text = el.textContent ?? '';
    expect(text).toContain('Waits since');
    expect(text).toContain('(3 packages)');
    expect(text).toContain('Not reported yet');
    expect(text).toContain('Flui never reboots these nodes');
    const since = formatDate('2026-12-01T08:00:00Z', 'mediumDate', TestBed.inject(LOCALE_ID));
    expect(text).toContain(`Waits since ${since}`);
    expect(text).toContain('Applied in the next window');
    const link = el.querySelector('a[href="/cluster/c1/overview"]');
    expect(link?.textContent).toContain('Set one in the overview');
  });

  it('turns the updates off for the whole cluster', () => {
    const el = render();
    const button = Array.from(el.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Turn off'),
    ) as HTMLButtonElement;
    button.click();
    expect(setSecurityUpdates).toHaveBeenCalledWith('c1', false);
  });
});
