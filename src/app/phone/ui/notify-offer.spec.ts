import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { PushService, PushStatus } from '../../core/services/push.service';
import { SandboxService } from '../../core/services/sandbox.service';
import { NotifyOffer } from './notify-offer';

describe('the offer to be told', () => {
  const status = signal<PushStatus>('off');
  const known = signal(true);
  const visitor = signal(false);
  const look = jasmine.createSpy('look').and.resolveTo();
  const turnOn = jasmine.createSpy('turnOn').and.resolveTo();

  const open = () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [NotifyOffer],
      providers: [
        {
          provide: PushService,
          useValue: { status, known, look, turnOn, busy: signal(false), problem: signal(null) },
        },
        { provide: SandboxService, useValue: { visitor } },
      ],
    });
    const fixture = TestBed.createComponent(NotifyOffer);
    fixture.detectChanges();
    const find = (id: string) =>
      (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(`[data-testid="${id}"]`);
    return { fixture, find };
  };

  beforeEach(() => {
    localStorage.removeItem('flui:notify-offer-answered');
    status.set('off');
    known.set(true);
    visitor.set(false);
    turnOn.calls.reset();
  });
  afterAll(() => localStorage.removeItem('flui:notify-offer-answered'));

  it('turns them on with one tap, and is gone once they are', () => {
    const { fixture, find } = open();
    find('notify-yes')!.click();
    expect(turnOn).toHaveBeenCalledTimes(1);
    status.set('on');
    fixture.detectChanges();
    expect(find('notify-offer')).toBeNull();
    status.set('off');
    expect(open().find('notify-offer')).toBeNull();
  });

  it('waits to know whether they are on already', () => {
    known.set(false);
    expect(open().find('notify-offer')).toBeNull();
  });

  it('is not made again after a no', () => {
    const { fixture, find } = open();
    find('notify-no')!.click();
    fixture.detectChanges();
    expect(find('notify-offer')).toBeNull();
    expect(open().find('notify-offer')).toBeNull();
  });

  it('is not made where it cannot be kept, nor to a visitor', () => {
    status.set('blocked');
    expect(open().find('notify-offer')).toBeNull();
    status.set('off');
    visitor.set(true);
    expect(open().find('notify-offer')).toBeNull();
  });
});
