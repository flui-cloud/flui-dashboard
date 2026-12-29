import { CUSTOM_ELEMENTS_SCHEMA, signal } from '@angular/core';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { ApplicationsService } from '../../../core/api/api/applications.service';
import { AppConfigService } from '../../../core/services/app-config.service';
import { SandboxService } from '../../../core/services/sandbox.service';
import { ApplicationService } from '../../service/application.service';
import { inView } from '../../stacks/testing/in-view';
import { AppBackupDecisionComponent } from './app-backup-decision.component';
import { AppBackupProtectionComponent } from './app-backup-protection.component';
import { AppSnapshotsTabComponent } from './app-snapshots-tab.component';
import { AppVolumeBackupsComponent } from './app-volume-backups.component';
import { DbLogicalBackupComponent } from './db-logical-backup.component';
import { DbPitrComponent } from './db-pitr.component';

const VOLUMES = '/api/v1/applications/a1/volumes';
const IN_USE = {
  code: 'RESTORED_DATA_IN_USE',
  message: 'It did not bind. The data it had before is kept in the volume pv-1.',
};
const UNFINISHED = {
  code: 'VOLUME_SWAP_UNFINISHED',
  message: 'It did not go. Its data is kept in the volume pv-1. Do not start it before.',
};

describe('the backups of an application, once a switch of its volume failed', () => {
  let fixture: ComponentFixture<AppSnapshotsTabComponent>;
  let http: HttpTestingController;
  const app = signal<unknown>({ id: 'a1', slug: 'db', clusterId: 'c1' });
  const refreshApplication = jasmine.createSpy('refreshApplication');
  const copy = {
    exportId: 'copy-1',
    sourcePvcName: 'data',
    ready: true,
    createdAt: '2026-12-20T03:00:00Z',
  };
  const spare = {
    name: 'data-restored',
    kind: 'restored',
    size: '1Gi',
    createdAt: null,
    inUse: false,
    restoredFrom: 'copy-1',
    replaces: 'data',
  };
  const element = () => fixture.nativeElement as HTMLElement;
  const alert = () => element().querySelector<HTMLElement>('[data-testid="swap-failed"]');
  const button = (label: string) =>
    [...element().querySelectorAll('button')].find((b) => b.textContent!.trim() === label)!;

  async function settle(): Promise<void> {
    for (let round = 0; round < 4; round++) {
      http
        .match(`${VOLUMES}/spare`)
        .filter((r) => !r.cancelled)
        .forEach((r) => r.flush([spare]));
      await fixture.whenStable();
      fixture.detectChanges();
    }
  }
  async function open(): Promise<void> {
    fixture = TestBed.createComponent(AppSnapshotsTabComponent);
    fixture.detectChanges();
    await settle();
  }
  async function refuse(status: number, body: object | null): Promise<void> {
    http.expectOne(`${VOLUMES}/data/swap`).flush(body, { status, statusText: 'No' });
    await settle();
  }
  async function restoreAndSwitch(status: number, body: object | null): Promise<void> {
    button('Restore').click();
    fixture.detectChanges();
    element().querySelector<HTMLInputElement>('[role="dialog"] input')!.click();
    fixture.detectChanges();
    button('Restore and switch').click();
    http
      .expectOne('/api/v1/applications/a1/snapshots/copy-1/restore')
      .flush({ newPvcName: 'data-restored', operationId: 'o1' });
    await settle();
    await refuse(status, body);
  }

  beforeEach(async () => {
    refreshApplication.calls.reset();
    refreshApplication.and.resolveTo(null);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withXhr()),
        provideHttpClientTesting(),
        { provide: AppConfigService, useValue: { apiBaseUrl: '' } },
        { provide: SandboxService, useValue: { guest: () => false } },
        { provide: ApplicationService, useValue: { selectedApplication: app, refreshApplication } },
        {
          provide: ApplicationsService,
          useValue: {
            applicationSnapshotsControllerListSnapshotsForApp: () =>
              of({ supported: true, items: [copy] }),
          },
        },
      ],
    }).overrideComponent(AppSnapshotsTabComponent, {
      remove: {
        imports: [
          AppBackupDecisionComponent,
          AppBackupProtectionComponent,
          AppVolumeBackupsComponent,
          DbLogicalBackupComponent,
          DbPitrComponent,
        ],
      },
      add: { schemas: [CUSTOM_ELEMENTS_SCHEMA] },
    });
    http = TestBed.inject(HttpTestingController);
    await open();
  });

  it('keeps what it said until somebody closes it', async () => {
    await restoreAndSwitch(400, IN_USE);
    expect(element().querySelector('[role="dialog"]')).toBeNull();
    expect(inView(alert()!)).toContain('The restored data is in use');
    expect(inView(alert()!)).toContain('the data from before is kept');
    expect(inView(alert()!)).not.toContain('pv-1');
    expect(alert()!.textContent).toContain(IN_USE.message);
    button('Refresh').click();
    await settle();
    expect(alert()).not.toBeNull();
    fixture.destroy();
    await open();
    expect(alert()!.textContent).toContain(IN_USE.message);
    button('Close').click();
    fixture.detectChanges();
    expect(alert()).toBeNull();
  });

  it('still shows the copies and the volumes, as they are now', async () => {
    await restoreAndSwitch(400, IN_USE);
    expect(element().querySelector('[data-testid="snapshot-table"]')).not.toBeNull();
    expect(element().textContent).toContain('data-restored');
    expect(element().textContent).not.toContain('Request failed');
  });

  it('says not to start a database without its volume, and offers nothing that would', async () => {
    await restoreAndSwitch(400, UNFINISHED);
    expect(inView(alert()!)).toContain('Do not start the database');
    expect(inView(alert()!)).not.toContain('pv-1');
    expect(button('Use this').disabled).toBeTrue();
    expect(button('Take a copy').disabled).toBeTrue();
    button('Restore').click();
    fixture.detectChanges();
    const change = element().querySelector<HTMLInputElement>('[role="dialog"] input')!;
    expect(change.disabled).toBeTrue();
    expect(button('Restore').disabled).toBeFalse();
    button('Cancel').click();
    fixture.detectChanges();
    button('Close').click();
    fixture.detectChanges();
    expect(button('Use this').disabled).toBeFalse();
    expect(button('Take a copy').disabled).toBeFalse();
  });

  it('says it also of a volume that was to be used, until it is tried again', async () => {
    spyOn(window, 'confirm').and.returnValue(true);
    button('Use this').click();
    await refuse(409, { message: 'A job still has it. Try again later.' });
    expect(inView(alert()!)).toContain('Not switched to the other volume');
    expect(inView(alert()!)).toContain('Check that the application runs');
    expect(alert()!.textContent).toContain('A job still has it.');
    button('Use this').click();
    fixture.detectChanges();
    expect(alert()).toBeNull();
    http.expectOne(`${VOLUMES}/data/swap`).flush({ operationId: 'o2' });
    await settle();
    expect(alert()).toBeNull();
  });

  it('reads the application again after a switch, whatever became of it', async () => {
    refreshApplication.and.rejectWith(new Error('No answer'));
    await restoreAndSwitch(400, UNFINISHED);
    expect(refreshApplication).toHaveBeenCalledOnceWith('a1');
    expect(alert()).not.toBeNull();
    button('Close').click();
    fixture.detectChanges();
    spyOn(window, 'confirm').and.returnValue(true);
    button('Use this').click();
    http.expectOne(`${VOLUMES}/data/swap`).flush({ operationId: 'o2' });
    await settle();
    expect(refreshApplication).toHaveBeenCalledTimes(2);
  });

  it('does not bring the application back for whoever has left it meanwhile', async () => {
    spyOn(window, 'confirm').and.returnValue(true);
    button('Use this').click();
    app.set({ id: 'a2', slug: 'other', clusterId: 'c1' });
    http.expectOne(`${VOLUMES}/data/swap`).flush({ operationId: 'o2' });
    await settle();
    expect(refreshApplication).not.toHaveBeenCalled();
    app.set({ id: 'a1', slug: 'db', clusterId: 'c1' });
  });

  it('does not say that nothing changed when nobody answered', async () => {
    await restoreAndSwitch(504, null);
    expect(inView(alert()!)).toContain('It is not known which data the application uses now');
    expect(alert()!.textContent).not.toContain('Http failure');
  });

  it('says nothing of it on another application', async () => {
    await restoreAndSwitch(400, UNFINISHED);
    fixture.destroy();
    app.set({ id: 'a2', slug: 'other', clusterId: 'c1' });
    fixture = TestBed.createComponent(AppSnapshotsTabComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    http.expectOne('/api/v1/applications/a2/volumes/spare').flush([spare]);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(alert()).toBeNull();
    expect(button('Use this').disabled).toBeFalse();
    app.set({ id: 'a1', slug: 'db', clusterId: 'c1' });
  });
});
