import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Route, Router, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { LayoutService } from '../core/services/layout.service';
import { InboxStore } from '../core/services/inbox.store';
import { SandboxService } from '../core/services/sandbox.service';
import { ConsoleNav } from '../layout/console/console-nav';
import { PhonePreload } from './phone-preload';
import { PhoneTabs } from './phone-tabs';
import { PhoneGoing } from './ui/going';
import { PhoneWaiting } from './ui/waiting';

@Component({ template: '' })
class Page {}

@Component({ imports: [PhoneGoing, PhoneTabs], template: '<app-going /><app-phone-tabs />' })
class Frame {}

describe('A tap on a phone', () => {
  it('is answered at once, while the page is still on its way', async () => {
    let arrive!: (page: typeof Page) => void;
    const page = new Promise<typeof Page>((resolve) => (arrive = resolve));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'assistant', component: Page },
          { path: 'monitor', loadComponent: () => page },
        ]),
        { provide: ConsoleNav, useValue: { sections: () => [] } },
        {
          provide: InboxStore,
          useValue: { waiting: () => 0, latest: () => [], available: () => true },
        },
        { provide: SandboxService, useValue: { guest: () => false, allows: () => true } },
      ],
    });
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/assistant');
    const fixture = TestBed.createComponent(Frame);
    const here = () => fixture.nativeElement.querySelector('[aria-current]')?.dataset['testid'];
    const going = () => fixture.nativeElement.querySelector('.fa-going');
    fixture.detectChanges();
    expect(here()).toBe('tab-chat');
    expect(going()).toBeNull();

    const gone = router.navigateByUrl('/monitor');
    await new Promise((later) => setTimeout(later));
    fixture.detectChanges();
    expect(router.url).toBe('/assistant');
    expect(here()).toBe('tab-monitor');
    expect(going()).not.toBeNull();

    arrive(Page);
    await gone;
    fixture.detectChanges();
    expect(here()).toBe('tab-monitor');
    expect(going()).toBeNull();
  });

  it('finds the screens of the app already there, and fetches no other page', () => {
    let phone = true;
    TestBed.configureTestingModule({
      providers: [{ provide: LayoutService, useValue: { phone: () => phone } }],
    });
    const load = jasmine.createSpy('load').and.returnValue(of(null));
    const ask = (route: Route) => TestBed.inject(PhonePreload).preload(route, load).subscribe();
    ask({ path: 'cluster' });
    expect(load).not.toHaveBeenCalled();
    ask({ path: 'monitor', data: { app: true } });
    expect(load).toHaveBeenCalledTimes(1);
    phone = false;
    ask({ path: 'inbox', data: { app: true } });
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('waits in the shape of what comes, and says so once', () => {
    const fixture = TestBed.createComponent(PhoneWaiting);
    fixture.componentRef.setInput('rows', 3);
    fixture.componentRef.setInput('icon', true);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelectorAll('.fa-waiting__line').length).toBe(3);
    expect(root.querySelectorAll('.fa-wait--icon').length).toBe(3);
    expect(root.getAttribute('role')).toBe('status');
    expect(root.querySelector('[role]')).toBeNull();
  });
});
