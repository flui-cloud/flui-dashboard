import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { ApplicationsService } from '../../../core/api/api/applications.service';
import { PromotionPreviewDto } from '../../../core/api/model/promotionPreviewDto';
import { MaskModeService } from '../../../core/services/mask-mode.service';
import { ToastService } from '../../../shared/services/toast.service';
import { ApplicationService } from '../../service/application.service';
import { ProjectsService } from '../../service/projects.service';
import { AppPromotionDialog } from './app-promotion-dialog';

const app = (id: string, projectId: string) => ({
  id,
  name: 'web',
  category: 'user',
  sourceType: 'git_build',
  sourceConfig: {},
  projectId,
});
const DIGEST = `sha256:${'a'.repeat(64)}`;
const preview = (over: Partial<PromotionPreviewDto> = {}): PromotionPreviewDto => ({
  possible: true,
  from: {
    id: 'staging',
    name: 'web',
    version: { revisionNumber: 7, digest: DIGEST, commitSha: null },
  },
  to: { id: 'production', name: 'web', version: null },
  refusals: [],
  confirmation: null,
  warnings: [],
  noted: [],
  keeps: ['variables', 'volumes'],
  differences: { variablesOnlyOnSource: ['FEATURE_X'], variablesOnlyHere: [], settings: [] },
  alsoToRelease: [],
  ...over,
});

describe('the promotion of a version to another application', () => {
  let fixture: ComponentFixture<AppPromotionDialog>;
  let api: { [call: string]: jasmine.Spy };
  let close: jasmine.Spy;
  const element = () => fixture.nativeElement as HTMLElement;
  const text = () => element().textContent ?? '';
  const go = () => element().querySelector<HTMLButtonElement>('[data-testid="promote"]')!;
  const settle = async () => {
    await fixture.whenStable();
    fixture.detectChanges();
  };

  async function choose(first: PromotionPreviewDto): Promise<void> {
    close = jasmine.createSpy('close');
    api = {
      applicationPromotionControllerPreview: jasmine
        .createSpy('preview')
        .and.returnValue(of(first)),
      applicationPromotionControllerPromote: jasmine.createSpy('promote').and.returnValue(of({})),
    };
    const source = app('staging', 'p1');
    TestBed.configureTestingModule({
      providers: [
        { provide: DIALOG_DATA, useValue: { source, revisionNumber: 7 } },
        { provide: ToastService, useValue: { showSuccess: () => 0 } },
        { provide: DialogRef, useValue: { close } },
        { provide: ApplicationsService, useValue: api },
        { provide: MaskModeService, useValue: { enabled: signal(false) } },
        {
          provide: ApplicationService,
          useValue: { applications: signal([source, app('production', 'p2')]) },
        },
        {
          provide: ProjectsService,
          useValue: { projects: signal([{ id: 'p2', name: 'Production' }]) },
        },
      ],
    });
    fixture = TestBed.createComponent(AppPromotionDialog);
    fixture.detectChanges();
    const select = element().querySelector('select')!;
    select.value = 'production';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    await settle();
  }

  it('says where it goes and what stays, and sends the image that was shown', async () => {
    await choose(preview());
    expect(text()).toContain('web, in Production');
    expect(text()).toContain('keeps its own variables, volumes');
    expect(text()).toContain('FEATURE_X');
    go().click();
    await settle();
    expect(api['applicationPromotionControllerPromote']).toHaveBeenCalledOnceWith(
      'production',
      'staging',
      { revisionNumber: 7, digest: DIGEST },
    );
    expect(close).toHaveBeenCalled();
  });

  it('asks to accept what Flui does not know before it goes', async () => {
    await choose(
      preview({ confirmation: { code: 'BUILD_VALUES_UNKNOWN', message: 'Not known.' } }),
    );
    expect(text()).toContain('even if the image may hold addresses or keys of');
    expect(go().disabled).toBeTrue();
    element().querySelector<HTMLInputElement>('[data-testid="promotion-accept"]')!.click();
    fixture.detectChanges();
    go().click();
    await settle();
    const [, , body] = api['applicationPromotionControllerPromote'].calls.mostRecent().args;
    expect(body.acceptUnknownBuildValues).toBeTrue();
  });

  it('gives the reasons and goes nowhere when it cannot be promoted', async () => {
    const refusals = [{ code: 'DIFFERENT_PORT', message: 'Another port.' }];
    await choose(preview({ possible: false, refusals }));
    expect(text()).toContain('Another port.');
    expect(go().disabled).toBeTrue();
  });

  it('shows it again when another release came first, and keeps the dialog open', async () => {
    await choose(preview());
    const error = { code: 'NEWER_RELEASE', message: 'A newer release was started meanwhile.' };
    api['applicationPromotionControllerPromote'].and.returnValue(
      throwError(() => new HttpErrorResponse({ status: 409, error })),
    );
    go().click();
    await settle();
    expect(text()).toContain('A newer release was started meanwhile.');
    expect(api['applicationPromotionControllerPreview']).toHaveBeenCalledTimes(2);
    expect(close).not.toHaveBeenCalled();
  });
});
