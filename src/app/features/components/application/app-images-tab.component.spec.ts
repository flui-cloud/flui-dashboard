import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AvailableVersionDto } from '../../../core/api/model/availableVersionDto';
import { ToastService } from '../../../shared/services/toast.service';
import { AppDeployStateService } from '../../service/app-deploy-state.service';
import { AppReleaseService } from '../../service/app-release.service';
import { AppVersioningService } from '../../service/app-versioning.service';
import { ApplicationService } from '../../service/application.service';
import { ImageRegistryFeatureService } from '../../service/image-registry.service';
import { AppImagesTabComponent } from './app-images-tab.component';

const OLD = {
  tag: '1.2.0',
  imageRef: 'registry.example/acme/api:1.2.0',
  versionId: 12,
  isCurrentlyDeployed: false,
  isLatestRelease: false,
  releaseCount: 1,
} as unknown as AvailableVersionDto;

const NEEDED = {
  status: 400,
  error: {
    message:
      'A rollback to one of the latest releases would need this image version. Pass force=true to delete it anyway: those releases can then no longer be restored.',
  },
};

describe('deleting an image of an application', () => {
  let fixture: ComponentFixture<AppImagesTabComponent>;
  let remove: jasmine.Spy;
  let deploy: jasmine.Spy;
  let toast: jasmine.SpyObj<ToastService>;
  const dialog = () =>
    (fixture.nativeElement as HTMLElement).querySelector('app-release-delete-dialog')!;
  const button = () =>
    Array.from(dialog().querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Delete image'),
    )!;
  const press = async () => {
    button().click();
    await fixture.whenStable();
    fixture.detectChanges();
  };

  beforeEach(async () => {
    remove = jasmine.createSpy('delete').and.resolveTo([]);
    deploy = jasmine.createSpy('deploy');
    toast = jasmine.createSpyObj<ToastService>('ToastService', [
      'showSuccess',
      'showWarning',
      'showError',
      'showInfo',
    ]);
    TestBed.configureTestingModule({
      imports: [AppImagesTabComponent],
      providers: [
        provideRouter([]),
        { provide: ToastService, useValue: toast },
        { provide: ImageRegistryFeatureService, useValue: { deleteGhcrVersion: remove } },
        { provide: AppReleaseService, useValue: { subscribe: () => undefined } },
        {
          provide: ApplicationService,
          useValue: {
            selectedApplication: signal({ id: 'a1', sourceType: 'docker_image' }),
            deploy,
          },
        },
        {
          provide: AppDeployStateService,
          useValue: {
            resumeFromLastOperation: () => undefined,
            isReleasing: () => false,
            isCurrentRow: () => false,
            currentlyDeployed: signal(null),
            deployInFlight: signal(null),
            progress: signal(null),
          },
        },
        {
          provide: AppVersioningService,
          useValue: {
            reset: () => undefined,
            loadAvailableVersions: () => Promise.resolve(),
            versions: signal([OLD]),
            error: signal(null),
            credentialProblem: signal(null),
            sourceType: signal(null),
            loading: signal(false),
            loadingMore: signal(false),
            hasMore: signal(false),
            hasUpdate: signal(false),
          },
        },
      ],
    });
    fixture = TestBed.createComponent(AppImagesTabComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.componentInstance.openDelete(OLD);
    fixture.detectChanges();
  });

  it('asks again, in plain words, when a rollback would need it', async () => {
    remove.and.rejectWith(NEEDED);
    await press();
    expect(remove).toHaveBeenCalledOnceWith('a1', 12, false);
    expect(dialog().textContent).toContain('you can no longer go back to that release');
    expect(dialog().textContent).not.toContain('force=true');
    expect(button().disabled).toBeTrue();
    expect(toast.showError).not.toHaveBeenCalled();
  });

  it('deletes it anyway when told so, and names what cannot come back', async () => {
    remove.and.rejectWith(NEEDED);
    await press();
    remove.and.resolveTo([{ revisionNumber: 12 }, { revisionNumber: 9 }]);
    dialog().querySelector<HTMLInputElement>('input[type="checkbox"]')!.click();
    fixture.detectChanges();
    await press();
    expect(remove.calls.mostRecent().args).toEqual(['a1', 12, true]);
    const [said] = toast.showWarning.calls.mostRecent().args as [{ message: string }];
    expect(said.message).toBe('Revisions #12, #9 can no longer be restored.');
    expect(dialog()).toBeNull();
  });

  it('says in the dialog why a release was refused, and keeps it open', async () => {
    const message = 'Flui is working on the data here.';
    deploy.and.rejectWith({ status: 409, error: { code: 'STACK_INSTANCE_BUSY', message } });
    const tab = fixture.componentInstance;
    tab.deleteTarget.set(null);
    tab.openDeploy(OLD);
    fixture.detectChanges();
    await tab.confirmDeploy('');
    fixture.detectChanges();
    const asked = (fixture.nativeElement as HTMLElement).querySelector('app-release-deploy-dialog');
    expect(asked?.textContent).toContain(message);
  });
});
