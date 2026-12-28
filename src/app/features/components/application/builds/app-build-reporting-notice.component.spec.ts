import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { ApplicationsService } from '../../../../core/api/api/applications.service';
import { BuildReportingDto } from '../../../../core/api/model/buildReportingDto';
import { ConfirmService } from '../../../../ui/overlays/confirm';
import { AppBuildReportingNoticeComponent } from './app-build-reporting-notice.component';

describe('whether the builds of an application can report back', () => {
  let fixture: ComponentFixture<AppBuildReportingNoticeComponent>;
  let view: jasmine.Spy;
  let repair: jasmine.Spy;
  let confirm: jasmine.Spy;
  const element = () => fixture.nativeElement as HTMLElement;
  const text = () => (element().textContent ?? '').replace(/\s+/g, ' ').trim();
  const reporting = (over: Partial<BuildReportingDto> = {}): BuildReportingDto => ({
    repository: 'acme/shop',
    connectionProblem: null,
    needsRepair: false,
    applications: [
      { id: 'web', name: 'web' },
      { id: 'api', name: 'api' },
    ],
    hiddenApplications: 0,
    ...over,
  });
  const settle = async () => {
    await fixture.whenStable();
    fixture.detectChanges();
  };

  async function render(answer: ReturnType<jasmine.Func>, readOnly = false): Promise<void> {
    view = jasmine.createSpy('view').and.returnValue(answer);
    repair = jasmine
      .createSpy('repair')
      .and.returnValue(of({ repaired: [{ id: 'web', name: 'web' }], skipped: [] }));
    confirm = jasmine.createSpy('confirm').and.resolveTo(true);
    TestBed.configureTestingModule({
      imports: [AppBuildReportingNoticeComponent],
      providers: [
        {
          provide: ApplicationsService,
          useValue: { buildReportingControllerView: view, buildReportingControllerRepair: repair },
        },
        { provide: ConfirmService, useValue: { confirm } },
      ],
    });
    fixture = TestBed.createComponent(AppBuildReportingNoticeComponent);
    fixture.componentRef.setInput('appId', 'web');
    fixture.componentRef.setInput('readOnly', readOnly);
    fixture.detectChanges();
    await settle();
  }
  const button = () => element().querySelector<HTMLButtonElement>('[data-testid="repair-builds"]');

  it('says nothing when all is well, or with an API that does not know', async () => {
    await render(of(reporting()));
    expect(text()).toBe('');
    TestBed.resetTestingModule();
    await render(throwError(() => new HttpErrorResponse({ status: 404 })));
    expect(text()).toBe('');
  });

  it('says why finished builds are not released, in the words of the API', async () => {
    await render(
      of(reporting({ connectionProblem: 'GitHub is not connected.', needsRepair: true })),
    );
    expect(text()).toContain('GitHub is not connected.');
    expect(text()).toContain('Finished builds are kept and not released until then.');
    expect(button()).toBeNull();
  });

  it('repairs only after the person agreed, then says what was left', async () => {
    await render(of(reporting({ needsRepair: true, hiddenApplications: 1 })));
    expect(text()).toContain('web, api and 1 more share one build secret');
    confirm.and.resolveTo(false);
    button()!.click();
    await settle();
    expect(repair).not.toHaveBeenCalled();

    confirm.and.resolveTo(true);
    repair.and.returnValue(
      of({ repaired: [{ id: 'web', name: 'web' }], skipped: [{ id: 'api', name: 'api' }] }),
    );
    view.and.returnValue(of(reporting()));
    button()!.click();
    await settle();
    await settle();
    expect(repair).toHaveBeenCalledOnceWith('web', {});
    expect(text()).toContain('Repaired: web.');
    expect(text()).toContain('Deploy api again');
    expect(button()).toBeNull();
  });

  it('keeps the way to try again when GitHub refuses', async () => {
    await render(of(reporting({ needsRepair: true })));
    repair.and.returnValue(
      throwError(
        () => new HttpErrorResponse({ status: 400, error: { message: 'GitHub said no.' } }),
      ),
    );
    button()!.click();
    await settle();
    expect(text()).toContain('GitHub said no.');
    expect(button()).not.toBeNull();
  });

  it('offers no repair to someone who may only look', async () => {
    await render(of(reporting({ needsRepair: true })), true);
    expect(text()).toContain('share one build secret');
    expect(button()).toBeNull();
  });
});
