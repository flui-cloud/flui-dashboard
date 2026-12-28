import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { AuthService } from './auth.service';
import { SessionWatchService } from './session-watch.service';
import { PAGE_RELOAD } from '../utils/page-navigator';

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe('SessionWatchService', () => {
  let reloads: number;
  let visit: boolean;
  const currentUser = signal<{ userId: string } | null>(null);
  let other: BroadcastChannel;
  let heard: unknown[];

  beforeEach(() => {
    reloads = 0;
    visit = false;
    heard = [];
    currentUser.set({ userId: 'u1' });
    other = new BroadcastChannel('flui:sign-in');
    other.onmessage = (event) => heard.push(event.data);
    TestBed.configureTestingModule({
      providers: [
        {
          provide: AuthService,
          useValue: { currentUser, holdsToken: () => visit, isUserAuthenticated: () => true },
        },
        { provide: PAGE_RELOAD, useValue: () => reloads++ },
      ],
    });
  });

  afterEach(() => other.close());

  const start = async () => {
    TestBed.inject(SessionWatchService).start();
    TestBed.tick();
    await wait(30);
  };

  it('starts over when another tab signs out or changes account', async () => {
    await start();
    expect(heard).toEqual(['u1']);
    other.postMessage('u1');
    await wait(30);
    expect(reloads).toBe(0);
    other.postMessage('u2');
    await wait(30);
    expect(reloads).toBe(1);
    other.postMessage(null);
    await wait(30);
    expect(reloads).toBe(2);
  });

  it('tells the other tabs when this one signs out', async () => {
    await start();
    currentUser.set(null);
    TestBed.tick();
    await wait(30);
    expect(heard).toEqual(['u1', null]);
  });

  it('leaves a demo visit alone, which belongs to its own tab', async () => {
    visit = true;
    await start();
    expect(heard).toEqual([]);
    other.postMessage('u2');
    await wait(30);
    expect(reloads).toBe(0);
  });

  it('starts over instead of showing a page kept by the back button', async () => {
    await start();
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: false }));
    expect(reloads).toBe(0);
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
    expect(reloads).toBe(1);
  });
});
