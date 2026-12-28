import { DestroyRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { NavigationEnd, Router } from '@angular/router';
import { Subject } from 'rxjs';
import { AuthService, SignInState } from './auth.service';
import { AWAY_MS, FreshnessService, OLD_MS } from './freshness.service';
import { openPages, whenBack } from '../state/when-back';
import { SessionOverService } from './session-over.service';

const settled = async () => {
  for (let i = 0; i < 6; i++) await Promise.resolve();
};

describe('FreshnessService', () => {
  let answer: SignInState;
  let signedIn: boolean;
  let hidden: boolean;
  let online: boolean;
  let moved: Subject<unknown>;
  let fresh: FreshnessService;
  let asked: jasmine.Spy;
  let leave: () => void;

  const page = { onDestroy: (f: () => void) => (leave = f) } as unknown as DestroyRef;
  const look = (away: number) => {
    hidden = true;
    document.dispatchEvent(new Event('visibilitychange'));
    jasmine.clock().tick(away);
    hidden = false;
    document.dispatchEvent(new Event('visibilitychange'));
  };
  const network = (up: boolean) => {
    online = up;
    globalThis.dispatchEvent(new Event(up ? 'online' : 'offline'));
  };

  beforeEach(() => {
    openPages.clear();
    jasmine.clock().install();
    jasmine.clock().mockDate(new Date('2026-12-27T20:00:00Z'));
    answer = 'in';
    signedIn = true;
    hidden = false;
    online = true;
    moved = new Subject();
    asked = jasmine.createSpy('confirm').and.callFake(async () => answer);
    spyOnProperty(document, 'visibilityState').and.callFake(() => (hidden ? 'hidden' : 'visible'));
    spyOnProperty(navigator, 'onLine').and.callFake(() => online);
    TestBed.configureTestingModule({
      providers: [
        { provide: Router, useValue: { events: moved } },
        { provide: AuthService, useValue: { isUserAuthenticated: () => signedIn } },
        { provide: SessionOverService, useValue: { confirm: asked } },
      ],
    });
    fresh = TestBed.inject(FreshnessService);
  });
  afterEach(() => {
    fresh.ngOnDestroy();
    jasmine.clock().uninstall();
  });

  it('holds the page until who is signed in and what it shows were read again', async () => {
    const order: string[] = [];
    asked.and.callFake(async () => {
      order.push('who');
      return 'in';
    });
    whenBack(() => order.push('page'), page);
    look(AWAY_MS);
    expect(fresh.checking()).toBeTrue();
    await settled();
    await settled();
    expect(order).toEqual(['who', 'page']);
    expect(fresh.checking()).toBeFalse();
    expect(fresh.asOf()).toBeNull();
  });

  it('does not ask for a glance elsewhere, nor when nobody is signed in', async () => {
    look(AWAY_MS - 1);
    signedIn = false;
    look(AWAY_MS);
    await settled();
    expect(asked).not.toHaveBeenCalled();
  });

  it('says since when what is shown is old while Flui does not answer, then takes it back', async () => {
    answer = 'unknown';
    const read = jasmine.createSpy('read');
    whenBack(read, page);
    const left = new Date();
    look(AWAY_MS);
    await settled();
    expect(fresh.asOf()).toEqual(left);
    expect(read).not.toHaveBeenCalled();
    answer = 'in';
    jasmine.clock().tick(10_000);
    await settled();
    expect(read).toHaveBeenCalledTimes(1);
    expect(fresh.stale()).toBeFalse();
  });

  it('knows a lost network at once, and reads again when it is back', async () => {
    const read = jasmine.createSpy('read');
    whenBack(read, page);
    network(false);
    expect(fresh.offline()).toBeTrue();
    expect(fresh.stale()).toBeTrue();
    network(true);
    await settled();
    expect(read).toHaveBeenCalledTimes(1);
    expect(fresh.stale()).toBeFalse();
  });

  it('asks before saying anything about one call without an answer', async () => {
    fresh.unreached();
    expect(fresh.stale()).toBeFalse();
    jasmine.clock().tick(1000);
    await settled();
    expect(asked).toHaveBeenCalledTimes(1);
    expect(fresh.stale()).toBeFalse();
  });

  it('reads nothing for a page that was left', async () => {
    const read = jasmine.createSpy('read');
    whenBack(read, page);
    leave();
    look(AWAY_MS);
    await settled();
    expect(read).not.toHaveBeenCalled();
  });

  it('doubts an old page that cannot read itself again, until another one opens', async () => {
    const left = new Date();
    look(OLD_MS);
    await settled();
    await settled();
    expect(fresh.old()).toEqual(left);
    moved.next(new NavigationEnd(1, '/a', '/a'));
    expect(fresh.old()).toBeNull();
  });
});
