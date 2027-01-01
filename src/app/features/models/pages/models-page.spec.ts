import { Dialog } from '@angular/cdk/dialog';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { PermissionService } from '../../../core/services/permission.service';
import { ToastService } from '../../../shared/services/toast.service';
import { ConfirmService } from '../../../ui/overlays/confirm';
import { ClusterService } from '../../service/cluster.service';
import { ModelsService } from '../data/models.service';
import { access, cluster } from '../testing/models-fixture';
import { ModelsPage } from './models-page';

describe('the models applications can use', () => {
  let fixture: ComponentFixture<ModelsPage>;
  let api: jasmine.SpyObj<ModelsService>;
  let dialog: jasmine.SpyObj<Dialog>;

  const settle = async () => {
    for (let i = 0; i < 3; i++) {
      await new Promise((done) => setTimeout(done));
      fixture.detectChanges();
    }
  };
  const text = () => (fixture.nativeElement.textContent as string).replace(/\s+/g, ' ');
  const all = (id: string) => fixture.nativeElement.querySelectorAll(`[data-testid="${id}"]`);

  const open = async (over = {}, mayManage = true) => {
    localStorage.removeItem('flui:models-cluster');
    api = jasmine.createSpyObj('ModelsService', ['onCluster', 'removeGateway']);
    api.onCluster.and.resolveTo(cluster(over));
    api.removeGateway.and.resolveTo();
    dialog = jasmine.createSpyObj('Dialog', ['open']);
    TestBed.configureTestingModule({
      imports: [ModelsPage],
      providers: [
        provideRouter([]),
        { provide: ModelsService, useValue: api },
        { provide: Dialog, useValue: dialog },
        { provide: ConfirmService, useValue: { confirm: async () => true } },
        {
          provide: ToastService,
          useValue: jasmine.createSpyObj('ToastService', ['showSuccess', 'showError']),
        },
        {
          provide: ClusterService,
          useValue: {
            loadClusters: async () => undefined,
            clusters: signal([
              { id: 'control', name: 'control', status: 'active', clusterType: 'control' },
              { id: 'c1', name: 'production-eu', status: 'active', clusterType: 'workload' },
            ]),
          },
        },
        {
          provide: PermissionService,
          useValue: { loaded: signal(true), isAdmin: () => false, can: () => mayManage },
        },
      ],
    });
    fixture = TestBed.createComponent(ModelsPage);
    fixture.detectChanges();
    await settle();
  };

  it('opens on a cluster that runs applications, with its sources and who uses them', async () => {
    await open();
    expect(api.onCluster).toHaveBeenCalledWith('c1');
    expect(all('source').length).toBe(3);
    expect(text()).toContain('Sent to France');
    expect(text()).toContain('Mistral / large');
    expect(text()).toContain('1,240,000');
  });

  it('says in one line which provider is left out, and the reason one press away', async () => {
    await open({ withheld: ['scaleway'] });
    expect(all('withheld')[0].querySelector('summary').textContent).toContain(
      'Scaleway is not offered to applications',
    );
  });

  it('changes the account of a source', async () => {
    await open();
    dialog.open.and.returnValue({ closed: of(true) } as never);
    fixture.nativeElement.querySelector('[aria-label="Edit Mistral"]').click();
    await settle();
    expect(dialog.open.calls.mostRecent().args[1]!.data as unknown).toEqual({
      id: 'conn-1',
      label: 'Mistral',
      country: 'FR',
    });
    expect(api.onCluster).toHaveBeenCalledTimes(2);
  });

  it('leads to the models of the application that was chosen', async () => {
    await open();
    const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    dialog.open.and.returnValue({ closed: of('app-2') } as never);
    all('give-model')[0].click();
    await settle();
    expect(navigate).toHaveBeenCalledWith(['/apps/applications', 'app-2', 'models']);
  });

  it('offers to remove what nobody uses, and only then', async () => {
    await open();
    expect(all('remove-gateway').length).toBe(0);
    TestBed.resetTestingModule();
    await open({ applications: [] });
    all('remove-gateway')[0].click();
    await settle();
    expect(api.removeGateway).toHaveBeenCalledOnceWith('c1');
  });

  it('does not call ready what cannot be reached', async () => {
    await open({ gateway: 'failed', applications: [access({ state: 'waiting' })] });
    expect(all('using')[0].textContent).toContain('Not working');
  });

  it('asks nothing for an account that may not decide', async () => {
    await open({}, false);
    expect(api.onCluster).not.toHaveBeenCalled();
    expect(text()).toContain('Not for this account');
  });
});
