import { TestBed, discardPeriodicTasks, fakeAsync, tick } from '@angular/core/testing';
import { of } from 'rxjs';
import { MaintenanceNoticeBannerComponent } from './maintenance-notice-banner.component';
import {
  MaintenanceNotice,
  MaintenanceNoticeService,
} from '../../../features/service/maintenance-notice.service';

describe('MaintenanceNoticeBannerComponent', () => {
  const notice = (state: 'upcoming' | 'open'): MaintenanceNotice => ({
    clusterId: 'space',
    state,
    opensAt: '2026-12-14T03:00:00.000Z',
    closesAt: '2026-12-14T04:00:00.000Z',
    timezone: 'Europe/Rome',
    planned: ['A server restarts to finish installing its security updates.'],
    apps: [{ id: 'a1', name: 'shop' }],
    effect: 'your applications may stop for a few minutes while a server restarts',
    says: '',
  });

  const build = (notices: MaintenanceNotice[]) => {
    TestBed.configureTestingModule({
      providers: [{ provide: MaintenanceNoticeService, useValue: { list: () => of(notices) } }],
    });
    const fixture = TestBed.createComponent(MaintenanceNoticeBannerComponent);
    fixture.detectChanges();
    tick(0);
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  };

  it('shows nothing when no window has anything to do', fakeAsync(() => {
    const { el } = build([]);
    expect(el.querySelector('[data-testid="maintenance-notice"]')).toBeNull();
    discardPeriodicTasks();
  }));

  it('says what the next window will do, with the details behind a button', fakeAsync(() => {
    const { el, fixture } = build([notice('upcoming')]);
    expect(el.textContent).toContain('Maintenance');
    expect(el.textContent).toContain('your applications may stop for a few minutes');
    expect(el.textContent).not.toContain('security updates');

    (el.querySelector('button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(el.textContent).toContain(
      'A server restarts to finish installing its security updates.',
    );
    expect(el.textContent).toContain('Your applications there: shop.');
    discardPeriodicTasks();
  }));

  it('says the maintenance is under way while the window is open', fakeAsync(() => {
    const { el } = build([notice('open')]);
    expect(el.textContent).toContain('Maintenance under way');
    expect(el.textContent).toContain('Until ');
    discardPeriodicTasks();
  }));
});
