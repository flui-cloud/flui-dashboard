import { TestBed } from '@angular/core/testing';
import { NavigationEnd, NavigationError, Router } from '@angular/router';
import { Subject } from 'rxjs';
import { PAGE_NAVIGATOR } from '../utils/page-navigator';
import { PageLoadService, isMissingFile } from './page-load.service';

const gone = new TypeError('Failed to fetch dynamically imported module: https://x/chunk-A.js');

describe('PageLoadService', () => {
  let opened: string[];
  let online: boolean;
  let router: { navigated: boolean; events: Subject<unknown> };
  let service: PageLoadService;

  beforeEach(() => {
    opened = [];
    online = true;
    sessionStorage.removeItem('flui.page-load.last');
    spyOnProperty(navigator, 'onLine').and.callFake(() => online);
    router = { navigated: false, events: new Subject() };
    TestBed.configureTestingModule({
      providers: [
        { provide: Router, useValue: router },
        { provide: PAGE_NAVIGATOR, useValue: (url: string) => opened.push(url) },
      ],
    });
    service = TestBed.inject(PageLoadService);
  });
  afterEach(() => sessionStorage.removeItem('flui.page-load.last'));

  const fail = (url = '/inbox', error: unknown = gone) =>
    service.failed(new NavigationError(1, url, error));

  it('waits for the network, then opens the page nobody could see', () => {
    online = false;
    fail();
    expect(opened).toEqual([]);
    expect(service.missing()).toEqual({ url: '/inbox', blank: true });
    globalThis.dispatchEvent(new Event('online'));
    expect(opened).toEqual(['/inbox']);
  });

  it('leaves alone a page somebody is still working on', () => {
    online = false;
    router.navigated = true;
    fail();
    globalThis.dispatchEvent(new Event('online'));
    expect(opened).toEqual([]);
    service.tryAgain();
    expect(opened).toEqual(['/inbox']);
  });

  it('loads afresh once when a release replaced the file, and never in a loop', () => {
    fail();
    fail();
    expect(opened).toEqual(['/inbox']);
    expect(service.missing()?.url).toBe('/inbox');
  });

  it('says nothing about other errors, and forgets once a page opens', () => {
    fail('/apps', new Error('no such route'));
    expect(service.missing()).toBeNull();
    online = false;
    fail();
    router.events.next(new NavigationEnd(2, '/apps', '/apps'));
    expect(service.missing()).toBeNull();
  });

  it('knows how each browser says it', () => {
    for (const message of [
      'Failed to fetch dynamically imported module: x',
      'error loading dynamically imported module: x',
      'Importing a module script failed.',
    ])
      expect(isMissingFile(new TypeError(message))).toBeTrue();
    expect(isMissingFile(null)).toBeFalse();
  });
});
