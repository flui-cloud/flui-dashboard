import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { ApplicationsService } from '../../../core/api/api/applications.service';
import { AppRevisionResponseDto } from '../../../core/api/model/appRevisionResponseDto';
import { AppRollbackDialog } from './app-rollback-dialog';

const revision = (over: Partial<AppRevisionResponseDto>): AppRevisionResponseDto =>
  ({
    id: 'r4',
    revisionNumber: 4,
    imageRef: 'registry.example/acme/api:1.4.0@sha256:4444444444444444',
    imageDigest: 'sha256:4444444444444444',
    commitSha: '4444444aaaaaaa',
    replicas: 2,
    resourcesSnapshot: { cpu: { limit: '500m' }, memory: { limit: '512Mi' } },
    envKeys: ['LOG_LEVEL', 'FEATURE_NEW'],
    ...over,
  }) as AppRevisionResponseDto;

const THEN = revision({
  id: 'r2',
  revisionNumber: 2,
  imageRef: 'registry.example/acme/api:1.2.0',
  imageDigest: null,
  commitSha: '2222222aaaaaaa',
  resourcesSnapshot: { cpu: { limit: '500m' }, memory: { limit: '256Mi' } },
  envKeys: ['LOG_LEVEL', 'OLD_FLAG'],
});

describe('going back to an earlier revision', () => {
  let fixture: ComponentFixture<AppRollbackDialog>;
  let close: jasmine.Spy;
  const element = () => fixture.nativeElement as HTMLElement;
  const rows = () =>
    Array.from(element().querySelectorAll('[data-testid="rollback-summary"] tbody tr')).map((r) =>
      Array.from(r.children).map((c) => c.textContent?.trim()),
    );

  async function open(answer: unknown, runningId: string | null = 'r4'): Promise<void> {
    close = jasmine.createSpy('close');
    TestBed.configureTestingModule({
      imports: [AppRollbackDialog],
      providers: [
        { provide: DIALOG_DATA, useValue: { appId: 'a1', revisionNumber: 2, runningId } },
        { provide: DialogRef, useValue: { close } },
        {
          provide: ApplicationsService,
          useValue: { applicationReleasesControllerGetRevisions: () => answer },
        },
      ],
    });
    fixture = TestBed.createComponent(AppRollbackDialog);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  it('shows only what is different, with the variables that come and go', async () => {
    await open(of([revision({}), THEN]));
    expect(rows()).toEqual([
      ['Version', '1.4.0', '1.2.0'],
      ['Commit', '4444444', '2222222'],
      ['Image', '444444444444', 'Not known'],
      ['Memory limit', '512Mi', '256Mi'],
    ]);
    const text = element().textContent ?? '';
    expect(text).toContain('Back: OLD_FLAG');
    expect(text).toContain('Gone: FEATURE_NEW');
    expect(text).toContain('volumes');
  });

  it('says nothing about variables it cannot compare', async () => {
    await open(of([THEN]), null);
    expect(element().textContent).not.toContain('Back:');
    expect(rows()[0]).toEqual(['Version', 'Not known', '1.2.0']);
  });

  it('still lets a person go back when the revisions cannot be read', async () => {
    await open(throwError(() => new Error('down')));
    expect(element().textContent).toContain('What changes could not be read');
    element().querySelector<HTMLButtonElement>('[data-testid="confirm-rollback"]')!.click();
    expect(close).toHaveBeenCalledOnceWith(true);
  });
});
