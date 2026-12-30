import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { PermissionService } from '../../../core/services/permission.service';
import { ToastService } from '../../../shared/services/toast.service';
import { ConfirmService } from '../../../ui/overlays/confirm';
import {
  NodeMaintenanceRow,
  NodeMaintenanceService,
  NodeMaintenanceView,
  ServerIsolation,
} from '../../service/node-maintenance.service';
import { ClusterServerIsolationCard } from './cluster-server-isolation-card';

const server = (name: string, serverIsolation: NodeMaintenanceRow['serverIsolation']) =>
  ({ name, serverIsolation }) as NodeMaintenanceRow;

const viewOf = (
  serverIsolation: ServerIsolation,
  nodes: NodeMaintenanceRow[] = [],
): NodeMaintenanceView => ({ securityUpdates: 'on', nextWindow: null, serverIsolation, nodes });

describe('whether applications on the same server are kept apart', () => {
  let fixture: ComponentFixture<ClusterServerIsolationCard>;
  let save: jasmine.Spy;
  let confirm: jasmine.Spy;
  let showError: jasmine.Spy;
  let mayManage: boolean;
  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';
  const button = () => (fixture.nativeElement as HTMLElement).querySelector('button');
  const press = async () => {
    button()!.click();
    await fixture.whenStable();
    fixture.detectChanges();
  };

  function render(view: NodeMaintenanceView): void {
    TestBed.configureTestingModule({
      imports: [ClusterServerIsolationCard],
      providers: [
        { provide: NodeMaintenanceService, useValue: { setServerIsolation: save } },
        { provide: ConfirmService, useValue: { confirm } },
        { provide: ToastService, useValue: { showError } },
        { provide: PermissionService, useValue: { can: () => mayManage, load: () => undefined } },
      ],
    });
    fixture = TestBed.createComponent(ClusterServerIsolationCard);
    fixture.componentRef.setInput('clusterId', 'c1');
    fixture.componentRef.setInput('view', view);
    fixture.detectChanges();
  }

  beforeEach(() => {
    mayManage = true;
    save = jasmine
      .createSpy('save')
      .and.returnValue(of(viewOf({ choice: 'on', confirmed: false })));
    confirm = jasmine.createSpy('confirm').and.resolveTo(true);
    showError = jasmine.createSpy('showError');
  });

  it('claims it only when every server confirms it', () => {
    render(viewOf({ choice: 'on', confirmed: false }, [server('one', 'on'), server('two', null)]));
    expect(text()).toContain('Not confirmed everywhere');
    expect(text()).toContain('Not reported yet');
    expect(text()).not.toContain('Every server confirms it');
    fixture.componentRef.setInput('view', viewOf({ choice: 'on', confirmed: true }));
    fixture.detectChanges();
    expect(text()).toContain('Every server confirms it');
  });

  it('says which server cannot do it, in words a person knows', () => {
    render(
      viewOf({ choice: 'on', confirmed: false }, [
        server('one', 'no_tool'),
        server('two', 'pods_have_ipv6'),
      ]),
    );
    expect(text()).toContain('not every server can do it');
    expect(text()).toContain('Not possible on this server');
    expect(text()).not.toMatch(/\bpods?\b|namespace|ip6tables/i);
  });

  it('turns on only once confirmed, and hands over what the API answered', async () => {
    render(viewOf({ choice: 'undecided', confirmed: false }));
    expect(text()).toContain('Not decided');
    const changed = jasmine.createSpy('changed');
    fixture.componentInstance.changed.subscribe(changed);
    confirm.and.resolveTo(false);
    await press();
    expect(save).not.toHaveBeenCalled();
    confirm.and.resolveTo(true);
    await press();
    expect(save).toHaveBeenCalledOnceWith('c1', true);
    expect(changed).toHaveBeenCalledTimes(1);
  });

  it('says so when it could not be saved', async () => {
    save.and.returnValue(
      throwError(() => new HttpErrorResponse({ status: 409, error: { message: 'Busy.' } })),
    );
    render(viewOf({ choice: 'on', confirmed: true }));
    await press();
    expect(save).toHaveBeenCalledOnceWith('c1', false);
    expect(showError.calls.mostRecent().args[0].message).toBe('Busy.');
  });

  it('offers no change to who may only look', () => {
    mayManage = false;
    render(viewOf({ choice: 'off', confirmed: false }));
    expect(text()).toContain('guest areas and temporary instances');
    expect(button()).toBeNull();
  });
});
