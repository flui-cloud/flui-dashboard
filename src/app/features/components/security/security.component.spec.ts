import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { SecurityOverview } from '../../model/security-overview.models';
import { AgentCycleService } from '../../service/agent-cycle.service';
import { SecurityOverviewService } from '../../service/security-overview.service';
import { SecurityComponent } from './security.component';
import { securityOverview as overview } from './security-fixtures';

class FakeSecurity {
  readonly overview = signal<SecurityOverview | null>(null);
  readonly loading = signal(false);
  readonly refused = signal(false);
  readonly error = signal<string | null>(null);
  readonly load = jasmine.createSpy('load').and.resolveTo();
  readonly check = jasmine.createSpy('check').and.resolveTo();
  readonly markKnown = jasmine.createSpy('markKnown').and.resolveTo();
}

describe('the Security page', () => {
  let fixture: ComponentFixture<SecurityComponent>;
  let service: FakeSecurity;
  let cycle: jasmine.SpyObj<AgentCycleService>;

  const el = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const q = (testid: string): HTMLElement | null => el().querySelector(`[data-testid="${testid}"]`);
  const all = (testid: string): HTMLElement[] =>
    Array.from(el().querySelectorAll(`[data-testid="${testid}"]`));
  const render = (value: SecurityOverview | null): void => {
    service.overview.set(value);
    fixture.detectChanges();
  };

  beforeEach(async () => {
    service = new FakeSecurity();
    cycle = jasmine.createSpyObj<AgentCycleService>('AgentCycleService', [
      'runningUnder',
      'revoke',
    ]);
    cycle.runningUnder.and.returnValue(of([]));
    cycle.revoke.and.returnValue(
      of({
        concession: { id: 'c1', action: 'x', sentence: 'x', createdAt: '2026-11-12' },
        stopRequested: [],
        stillRunning: [],
      }),
    );
    await TestBed.configureTestingModule({
      imports: [SecurityComponent],
      providers: [
        provideRouter([]),
        { provide: SecurityOverviewService, useValue: service },
        { provide: AgentCycleService, useValue: cycle },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(SecurityComponent);
  });

  afterEach(() => fixture.destroy());

  it('reads on open and shows the page state', () => {
    render(overview());
    expect(service.load).toHaveBeenCalled();
    expect(q('security-state')?.textContent).toContain('Action needed');
    expect(q('exposure-reason')?.textContent).toContain('Flui 0.16.0 fixes 1');
  });

  it('lists what to fix first and keeps images waiting upstream behind a button', () => {
    render(overview());
    expect(all('exposure-row').length).toBe(1);
    expect(all('exposure-row')[0].textContent).toContain('Flui 0.16.0');
    q('exposure-waiting')?.click();
    fixture.detectChanges();
    expect(all('exposure-row').length).toBe(2);
  });

  it('says there is nothing to fix rather than drawing an empty table', () => {
    const o = overview();
    render({
      ...o,
      exposure: { ...o.exposure!, state: 'ok', update: null, items: [] },
    });
    expect(q('exposure-empty')).not.toBeNull();
    expect(q('exposure-waiting')).toBeNull();
  });

  it('shows what is granted permanently, the requests waiting and every node', () => {
    render(overview());
    expect(q('grants')?.textContent).toContain('Granted permanently');
    expect(q('metric-granted')?.textContent).toContain('Granted permanently');
    expect(all('grant-row').length).toBe(1);
    expect(q('access-requests')?.textContent).toContain('1 waiting');
    expect(all('node-row').length).toBe(2);
    expect(all('node-reboot')[1].textContent).toContain('In the window of');
  });

  it('draws only the blocks the API sent', () => {
    render(
      overview({
        exposure: undefined,
        nodeHygiene: undefined,
        runtime: undefined,
        clusters: undefined,
        nodes: undefined,
      }),
    );
    expect(q('exposure')).toBeNull();
    expect(q('nodes')).toBeNull();
    expect(q('runtime')).toBeNull();
    expect(q('metric-exploited')).toBeNull();
    expect(q('grants')).not.toBeNull();
    expect(el().textContent).not.toContain('clusters ·');
  });

  it('revokes with the Agents page’s confirmation, then reads the page again', () => {
    render(overview());
    q('revoke')?.click();
    fixture.detectChanges();
    expect(cycle.runningUnder).toHaveBeenCalledWith('c1');
    const dialog = el().querySelector('app-agent-revoke-dialog');
    expect(dialog).not.toBeNull();
    fixture.componentInstance['confirmRevoke'](false);
    expect(cycle.revoke).toHaveBeenCalledWith('c1', false);
    expect(service.load).toHaveBeenCalledTimes(2);
  });

  it('keeps Revoke off for whoever may only look at access', () => {
    const o = overview();
    render({ ...o, access: { ...o.access!, canRevoke: false } });
    expect((q('revoke') as HTMLButtonElement).disabled).toBeTrue();
  });

  it('offers Check now beside Exposure, and re-reads the vulnerability file with it', () => {
    render(overview());
    expect(q('exposure-file')?.textContent).toContain('Vulnerability file of');
    q('security-check')?.click();
    expect(service.check).toHaveBeenCalled();
    expect(q('security-refresh')).toBeNull();
  });

  it('only refreshes for whoever does not see Exposure', () => {
    render(overview({ exposure: undefined }));
    expect(q('security-check')).toBeNull();
    q('security-refresh')?.click();
    expect(service.load).toHaveBeenCalledTimes(2);
    expect(service.check).not.toHaveBeenCalled();
  });

  it('explains a refusal instead of an empty page', () => {
    service.refused.set(true);
    render(null);
    expect(q('security-refused')).not.toBeNull();
  });

  it('lists a new sign-in address and marks it known for whoever may', async () => {
    render(overview());
    const row = all('sign-in-new-address');
    expect(row.length).toBe(1);
    expect(row[0].textContent).toContain('203.0.113.7');
    q('mark-known')!.click();
    await fixture.whenStable();
    expect(service.markKnown).toHaveBeenCalledWith('a1');
  });

  it('keeps the button off for whoever may not mark an address known', () => {
    render(overview({ access: { ...overview().access!, canMarkKnown: false } }));
    expect((q('mark-known') as HTMLButtonElement).disabled).toBeTrue();
  });

  it('says there is nothing to look at when every sign-in used a certificate from a known address', () => {
    render(
      overview({
        access: {
          ...overview().access!,
          signIns: { withoutCertificate: [], newAddresses: [], failedAttempts: [] },
        },
      }),
    );
    expect(q('sign-ins')!.textContent).toContain('Nothing to look at');
  });
});
