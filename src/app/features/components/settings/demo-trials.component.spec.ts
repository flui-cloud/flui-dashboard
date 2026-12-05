import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { PermissionService } from '../../../core/services/permission.service';
import { ConfirmService } from '../../../ui/overlays/confirm';
import { SandboxTrial, SandboxTrialsService } from '../../service/sandbox-trials.service';
import { DemoTrialsComponent, trialTime, trialTone } from './demo-trials.component';

const trial = (over: Partial<SandboxTrial> = {}): SandboxTrial => ({
  id: 't1',
  email: 'ada@example.com',
  userId: 'u1',
  state: 'active',
  cohort: 'standard',
  days: 30,
  startedAt: '2026-11-15T10:00:00.000Z',
  endsAt: '2026-12-15T10:00:00.000Z',
  endedAt: null,
  daysLeft: 10,
  graceEndsAt: null,
  invitedAt: null,
  note: null,
  remindersSent: [],
  endNotice: null,
  lastSeenAt: '2026-12-04T10:00:00.000Z',
  area: 'p-ada',
  areaExpiresAt: '2026-12-29T10:00:00.000Z',
  changes: 0,
  ...over,
});

describe('DemoTrialsComponent', () => {
  const build = (trials: SandboxTrial[], canChange: boolean, confirmed = true) => {
    const service = {
      list: jasmine.createSpy('list').and.returnValue(of(trials)),
      invite: jasmine
        .createSpy('invite')
        .and.returnValue(of({ trial: trial({ state: 'invited' }), mailed: false })),
      extend: jasmine.createSpy('extend').and.returnValue(of(trial())),
      end: jasmine.createSpy('end').and.returnValue(of(trial({ state: 'ended' }))),
    };
    TestBed.configureTestingModule({
      imports: [DemoTrialsComponent],
      providers: [
        { provide: SandboxTrialsService, useValue: service },
        {
          provide: PermissionService,
          useValue: { can: (key: string) => canChange && key === 'sandbox:trials' },
        },
        { provide: ConfirmService, useValue: { confirm: async () => confirmed } },
      ],
    });
    const fixture = TestBed.createComponent(DemoTrialsComponent);
    fixture.detectChanges();
    return { fixture, service, el: fixture.nativeElement as HTMLElement };
  };

  it('lists each trial with its time and its space', () => {
    const { el } = build(
      [trial(), trial({ id: 't2', email: 'bo@example.com', cohort: 'early', state: 'waiting', startedAt: null, endsAt: null, days: 90, area: null })],
      false,
    );
    const row = el.querySelector('[data-trial="ada@example.com"]')?.textContent ?? '';
    expect(row).toContain('10 days left, until 2026-12-15');
    expect(row).toContain('p-ada');
    const early = el.querySelector('[data-trial="bo@example.com"]')?.textContent ?? '';
    expect(early).toContain('Early user');
    expect(early).toContain('90 days from the first deploy');
  });

  it('offers no change to someone who may only read', () => {
    const { el } = build([trial()], false);
    expect(el.querySelector('[data-testid="invite-open"]')).toBeNull();
    expect(el.textContent).not.toContain('More time');
  });

  it('invites, and says plainly when no mail went out', () => {
    const { el, fixture, service } = build([], true);
    (el.querySelector('[data-testid="invite-open"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    const component = fixture.componentInstance;
    component.inviteForm.setValue({ email: 'cy@example.com', days: null, note: '', early: true });
    component.invite();
    fixture.detectChanges();
    expect(service.invite).toHaveBeenCalledWith({
      email: 'cy@example.com',
      early: true,
      days: undefined,
      note: undefined,
    });
    expect(el.querySelector('[data-testid="trials-notice"]')?.textContent).toContain(
      'no mail could be sent',
    );
  });

  it('gives more time by date when one is given, by days otherwise', () => {
    const { fixture, service } = build([trial()], true);
    const component = fixture.componentInstance;
    component.openExtend(trial());
    component.extendForm.setValue({ days: 30, until: '2027-03-31', note: 'pilot' });
    component.extend();
    expect(service.extend).toHaveBeenCalledWith('t1', {
      days: undefined,
      until: '2027-03-31',
      note: 'pilot',
    });
  });

  it('ends a trial only once the operator confirms', async () => {
    const { fixture, service } = build([trial()], true, false);
    await fixture.componentInstance.confirmEnd(trial());
    expect(service.end).not.toHaveBeenCalled();
  });

  it('warns about an end that could not be mailed yet', () => {
    const { el } = build(
      [trial({ state: 'ended', endNotice: 'pending', graceEndsAt: '2026-12-29T10:00:00.000Z' })],
      false,
    );
    expect(el.querySelector('[data-testid="end-pending"]')).not.toBeNull();
  });
});

describe('trial time and tone', () => {
  it('raises the tone only in the last week and after the end', () => {
    expect(trialTone(trial({ daysLeft: 8 }))).toBe('success');
    expect(trialTone(trial({ daysLeft: 7 }))).toBe('warning');
    expect(trialTone(trial({ state: 'ended' }))).toBe('warning');
    expect(trialTone(trial({ state: 'waiting' }))).toBe('neutral');
  });

  it('says until when an ended trial is kept', () => {
    expect(
      trialTime(trial({ state: 'ended', graceEndsAt: '2026-12-29T10:00:00.000Z' })),
    ).toBe('Ended 2026-12-15, kept until 2026-12-29');
  });
});
