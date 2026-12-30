import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { ApplicationService, RemovalPreview } from '../../service/application.service';
import { CatalogService } from '../../service/catalog.service';
import { NotificationService } from '../../../core/services/notification.service';
import { ToastService } from '../../../shared/services/toast.service';
import { AppDeleteDialogComponent } from './app-delete-dialog.component';
import { AppGroupView, Application } from '../../model/application.models';

describe('what the delete dialog says will be lost', () => {
  let fixture: ComponentFixture<AppDeleteDialogComponent>;
  let getRemovalPreview: jasmine.Spy;
  let deleteApplication: jasmine.Spy;
  let uninstall: jasmine.Spy;
  let toast: jasmine.Spy;

  const primary = { id: 'app-1', name: 'immich', slug: 'immich' } as Application;
  const group = {
    id: 'g1',
    name: 'immich',
    slug: 'immich',
    type: 'composed',
    status: 'running',
    catalogInstallId: 'inst-1',
    components: [primary],
  } as unknown as AppGroupView;

  const preview: RemovalPreview = {
    removes: 'catalog-install',
    label: 'Uninstall Immich',
    applications: [{ id: 'app-1', name: 'immich', slug: 'immich' }],
    volumes: [
      {
        name: 'data-immich-postgres-0',
        namespace: 'user-dawit',
        applicationId: 'app-1',
        applicationName: 'immich-postgres',
        requested: '10Gi',
        requestedBytes: 10737418240,
        sizeLabel: '10 GiB',
        storageClass: 'flui-local',
        phase: 'Bound',
        attributedBy: 'volume-claim-template',
      },
    ],
    totalBytes: 10737418240,
    totalLabel: '10 GiB',
    volumesKnown: true,
    dataWarning: 'This also deletes 10 GiB of data in 1 volume. It cannot be undone.',
  };

  const build = async (
    answer: () => Promise<RemovalPreview>,
    inputs: Record<string, unknown> = {},
  ): Promise<void> => {
    getRemovalPreview = jasmine.createSpy('getRemovalPreview').and.callFake(answer);
    deleteApplication = jasmine.createSpy('deleteApplication').and.resolveTo();
    uninstall = jasmine.createSpy('uninstall').and.resolveTo({ applicationIds: ['app-1'] });
    toast = jasmine.createSpy('showInfo');
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [AppDeleteDialogComponent],
      providers: [
        provideHttpClient(withXhr()),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: ApplicationService,
          useValue: {
            getRemovalPreview,
            deleteApplication,
            loadApplications: jasmine.createSpy('loadApplications'),
            trackBundleUninstall: jasmine.createSpy('trackBundleUninstall'),
          },
        },
        { provide: CatalogService, useValue: { uninstall } },
        { provide: ToastService, useValue: { showInfo: toast } },
        { provide: NotificationService, useValue: { add: jasmine.createSpy('add') } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(AppDeleteDialogComponent);
    fixture.componentRef.setInput('group', group);
    fixture.componentRef.setInput('primary', primary);
    for (const [name, value] of Object.entries(inputs)) fixture.componentRef.setInput(name, value);
    fixture.detectChanges();
  };

  const openDialog = async (): Promise<string> => {
    const buttons: HTMLButtonElement[] = Array.from(
      fixture.nativeElement.querySelectorAll('button'),
    );
    buttons.find((b) => b.textContent?.trim() === 'Delete')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return (fixture.nativeElement.textContent ?? '') as string;
  };

  it('names the size before anything is deleted', async () => {
    await build(async () => preview);
    const text = await openDialog();
    expect(text).toContain('This also deletes 10 GiB of data in 1 volume.');
    expect(text).toContain('data-immich-postgres-0');
    expect(text).toContain('10 GiB');
  });

  it('says the volumes could not be read rather than implying there are none', async () => {
    await build(async () => ({ ...withDatabase, dataWarning: null, volumesKnown: false }));
    const text = await openDialog();
    expect(text).toContain('could not be read');
    expect(text).toContain('Assume data will be lost');
    expect(text).not.toContain('there is no stored data to lose');
  });

  const nothingStored = {
    ...preview,
    volumes: [],
    totalBytes: 0,
    totalLabel: '0 B',
    dataWarning: null,
  };
  const withDatabase: RemovalPreview = {
    ...nothingStored,
    dataWarning: 'This also deletes the database created for it. It cannot be undone.',
    snapshotOffer: [
      { serviceName: 'orders', block: 'postgresql', installId: 'inst-db', applicationId: 'app-db' },
    ],
    keptNote: '"cache" (redis) stays, because reports uses it too.',
  };

  const confirmDelete = async (): Promise<void> => {
    const input: HTMLInputElement = fixture.nativeElement.querySelector('#app-delete-confirm');
    input.value = 'immich';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    fixture.nativeElement.querySelector('.fl-dialog__footer .fl-btn--danger').click();
    await fixture.whenStable();
    fixture.detectChanges();
  };

  it('says no volume is attached, and only that, when nothing goes', async () => {
    await build(async () => ({ ...nothingStored, snapshotOffer: [], keptNote: null }));
    const text = await openDialog();
    expect(text).toContain('No persistent volume is attached to it.');
    expect(text).not.toContain('does not say what happens to databases');
  });

  it('names the databases that go and the ones that stay, with no volume at all', async () => {
    await build(async () => withDatabase);
    const text = await openDialog();
    expect(text).toContain('This also deletes the database created for it.');
    expect(text).toContain('orders');
    expect(text).toContain('postgresql');
    expect(text).toContain('"cache" (redis) stays');
    expect(text).not.toContain('No persistent volume');
  });

  it('names them when the volumes could not be read too', async () => {
    await build(async () => ({ ...withDatabase, volumesKnown: false }));
    const text = await openDialog();
    expect(text).toContain('Assume data will be lost');
    expect(text).toContain('orders');
    expect(text).toContain('"cache" (redis) stays');
  });

  it('never says nothing is lost when the API does not report databases', async () => {
    await build(async () => ({ ...nothingStored, removes: 'application' }), {
      group: { ...group, type: 'standalone', catalogInstallId: undefined },
    });
    const text = await openDialog();
    expect(text).toContain('does not say what happens to databases');
    expect(text).not.toContain('no stored data to lose');
  });

  it('says an older API takes the databases of a catalog install with it, every time', async () => {
    await build(async () => nothingStored);
    const text = await openDialog();
    expect(text).toContain('Databases created only for it are always deleted with it');
    expect(text).not.toContain('does not say what happens to databases');
  });

  const dangerButton = (): HTMLButtonElement =>
    fixture.nativeElement.querySelector('.fl-dialog__footer .fl-btn--danger');
  const typeName = (): void => {
    const input: HTMLInputElement = fixture.nativeElement.querySelector('#app-delete-confirm');
    input.value = 'immich';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };

  it('tells what the API says went with a stack, not what was shown before', async () => {
    await build(async () => withDatabase);
    uninstall.and.resolveTo({
      applicationIds: ['app-1'],
      servicesRemoved: [],
      servicesKept: [
        {
          name: 'orders',
          block: 'postgresql',
          reason: '"orders" stays, because shop uses it too.',
        },
      ],
    });
    await openDialog();
    await confirmDelete();
    const { message } = toast.calls.mostRecent().args[0];
    expect(message).toBe('"orders" stays, because shop uses it too.');
  });

  for (const kind of ['composed', 'standalone'] as const) {
    it(`deletes nothing (${kind}) until it is known what goes, and lets the person ask again`, async () => {
      let fails = true;
      await build(
        async () => {
          if (fails) throw new Error('500');
          return withDatabase;
        },
        { group: { ...group, type: kind } },
      );
      const text = await openDialog();
      expect(text).toContain('Could not check what this deletes');
      typeName();
      expect(dangerButton().disabled).toBeTrue();
      dangerButton().click();
      await fixture.whenStable();
      expect(uninstall).not.toHaveBeenCalled();
      expect(deleteApplication).not.toHaveBeenCalled();

      fails = false;
      fixture.nativeElement.querySelector('[data-testid="preview-again"]').click();
      await fixture.whenStable();
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('orders');
      expect(dangerButton().disabled).toBeFalse();
      await confirmDelete();
      if (kind === 'composed') expect(uninstall).toHaveBeenCalledOnceWith('inst-1', 'inst-db');
      else expect(deleteApplication).toHaveBeenCalledOnceWith('app-1', 'inst-db');
    });
  }

  it('always names the databases of an install to an API that knows them, even when there are none', async () => {
    await build(async () => ({ ...nothingStored, snapshotOffer: [], keptNote: null }));
    await openDialog();
    await confirmDelete();
    expect(uninstall).toHaveBeenCalledOnceWith('inst-1', '');
  });

  it('says afterwards what went and what stayed, with the reason', async () => {
    await build(async () => withDatabase);
    await openDialog();
    await confirmDelete();
    expect(toast).toHaveBeenCalledOnceWith(
      jasmine.objectContaining({
        title: 'Deleting immich',
        message:
          'orders (postgresql) goes with it. "cache" (redis) stays, because reports uses it too.',
        persistent: true,
      }),
    );
  });

  it('says what the API really took from a single application', async () => {
    await build(async () => withDatabase, { group: { ...group, type: 'standalone' } });
    deleteApplication.and.resolveTo({
      removed: [],
      kept: ['"orders" (postgresql) stays, because shop uses it too.'],
    });
    await openDialog();
    await confirmDelete();
    expect(toast).toHaveBeenCalledOnceWith(
      jasmine.objectContaining({
        message: '"orders" (postgresql) stays, because shop uses it too.',
      }),
    );
  });

  it('holds the removal to the databases that were shown', async () => {
    await build(async () => withDatabase);
    await openDialog();
    await confirmDelete();
    expect(uninstall).toHaveBeenCalledOnceWith('inst-1', 'inst-db');
  });

  it('sends no list to an API that did not report any', async () => {
    await build(async () => nothingStored);
    await openDialog();
    await confirmDelete();
    expect(uninstall).toHaveBeenCalledOnceWith('inst-1', undefined);
  });

  it('can ask again for a removal that stopped, through the same confirmation', async () => {
    const stuck = { ...primary, status: 'deleting' } as Application;
    await build(async () => ({ ...nothingStored, snapshotOffer: [], keptNote: null }), {
      primary: stuck,
      group: { ...group, type: 'standalone', status: 'deleting', components: [stuck] },
    });
    const again = Array.from(
      fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>,
    ).find((b) => b.textContent?.includes('Ask for the removal again'))!;
    again.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('A removal was already asked for.');
    await confirmDelete();
    expect(deleteApplication).toHaveBeenCalledOnceWith('app-1', '');
  });

  it('cannot be confirmed before it is known what goes', async () => {
    let answer!: (preview: RemovalPreview) => void;
    await build(() => new Promise<RemovalPreview>((resolve) => (answer = resolve)), {
      askNow: true,
    });
    fixture.detectChanges();
    const input: HTMLInputElement = fixture.nativeElement.querySelector('#app-delete-confirm');
    input.value = 'immich';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    const button: HTMLButtonElement = fixture.nativeElement.querySelector(
      '.fl-dialog__footer .fl-btn--danger',
    );
    expect(button.disabled).toBeTrue();
    answer(withDatabase);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(button.disabled).toBeFalse();
  });

  it('asks before it reads: the preview is only fetched when the dialog opens', async () => {
    await build(async () => preview);
    expect(getRemovalPreview).not.toHaveBeenCalled();
    await openDialog();
    expect(getRemovalPreview).toHaveBeenCalledWith('app-1');
  });
});
