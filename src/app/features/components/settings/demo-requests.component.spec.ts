import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { PermissionService } from '../../../core/services/permission.service';
import { ConfirmService } from '../../../ui/overlays/confirm';
import { SandboxSettings, SandboxSettingsService } from '../../service/sandbox-settings.service';
import { DemoRequestsComponent, newRequestToken } from './demo-requests.component';

const settings = (over: Partial<SandboxSettings> = {}): SandboxSettings => ({
  enabled: true,
  acceptingClaims: false,
  acceptingClaimsSource: 'set',
  clusterId: 'c1',
  clusterName: 'demo-cluster-2',
  clusterStatus: 'ready',
  clusterSource: 'environment',
  maxSlots: 12,
  maxSlotsSource: 'set',
  claimedAreas: 0,
  trialRequestUrl: null,
  trialRequestUrlSource: 'environment',
  trialRequestToken: false,
  trialRequestTokenSource: 'environment',
  updatedAt: null,
  ...over,
});

describe('DemoRequestsComponent', () => {
  const build = (perms: string[], current = settings(), confirmed = true) => {
    const service = {
      get: jasmine.createSpy('get').and.returnValue(of(current)),
      update: jasmine.createSpy('update').and.callFake((change: Record<string, unknown>) =>
        of({
          ...current,
          ...('trialRequestUrl' in change
            ? { trialRequestUrl: change['trialRequestUrl'] as string, trialRequestUrlSource: 'set' }
            : {}),
          ...('trialRequestToken' in change
            ? { trialRequestToken: true, trialRequestTokenSource: 'set' }
            : {}),
        }),
      ),
    };
    const confirm = jasmine.createSpy('confirm').and.callFake(async () => confirmed);
    TestBed.configureTestingModule({
      imports: [DemoRequestsComponent],
      providers: [
        { provide: SandboxSettingsService, useValue: service },
        { provide: PermissionService, useValue: { can: (key: string) => perms.includes(key) } },
        { provide: ConfirmService, useValue: { confirm } },
      ],
    });
    const fixture = TestBed.createComponent(DemoRequestsComponent);
    fixture.detectChanges();
    return { fixture, service, confirm, el: fixture.nativeElement as HTMLElement };
  };

  it('makes a 64-character hex token', () => {
    expect(newRequestToken()).toMatch(/^[0-9a-f]{64}$/);
  });

  it('shows the page and whether a token is set, without any control for a reader', () => {
    const { el } = build([], settings({ trialRequestUrl: 'https://flui.cloud/try#space' }));
    expect(el.querySelector('[data-testid="demo-request-url"]')?.textContent).toContain(
      'https://flui.cloud/try#space',
    );
    expect(el.querySelector('[data-testid="demo-request-token"]')?.textContent).toContain('None');
    expect(el.querySelector('[data-testid="demo-new-token-button"]')).toBeNull();
  });

  it('saves the request page', () => {
    const { fixture, service } = build(['sandbox:operate']);
    fixture.componentInstance.urlForm.setValue({ url: 'https://flui.cloud/try#space' });
    fixture.componentInstance.saveUrl();
    expect(service.update).toHaveBeenCalledWith({
      trialRequestUrl: 'https://flui.cloud/try#space',
    });
  });

  it('sends a new token and shows it once', async () => {
    const { fixture, service, confirm, el } = build(['sandbox:operate']);
    await fixture.componentInstance.replaceToken(fixture.componentInstance.settings()!);
    fixture.detectChanges();
    expect(confirm).not.toHaveBeenCalled();
    const sent = service.update.calls.mostRecent().args[0].trialRequestToken as string;
    expect(sent).toMatch(/^[0-9a-f]{64}$/);
    expect(el.querySelector('[data-testid="demo-new-token"]')?.textContent).toContain(sent);
  });

  it('asks before replacing a token in use, and keeps it when told no', async () => {
    const { fixture, service, confirm } = build(
      ['sandbox:operate'],
      settings({ trialRequestToken: true, trialRequestTokenSource: 'set' }),
      false,
    );
    await fixture.componentInstance.replaceToken(fixture.componentInstance.settings()!);
    expect(confirm).toHaveBeenCalled();
    expect(service.update).not.toHaveBeenCalled();
  });

  it('stays hidden on an installation that does not report the request settings', () => {
    const old = settings();
    delete old.trialRequestToken;
    const { el } = build(['sandbox:operate'], old);
    expect(el.querySelector('[data-testid="demo-requests"]')).toBeNull();
  });
});
