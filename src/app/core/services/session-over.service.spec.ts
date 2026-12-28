import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { Router } from '@angular/router';
import { defer, of } from 'rxjs';
import { AuthService, SignInState } from './auth.service';
import { SessionOverService } from './session-over.service';
import { PAGE_NAVIGATOR, PAGE_RELOAD } from '../utils/page-navigator';

describe('SessionOverService', () => {
  let went: string[];
  let reloads: number;

  const build = (url: string, after: { state: SignInState; userId?: string }) => {
    went = [];
    reloads = 0;
    const state = signal<SignInState>('in');
    const currentUser = signal<{ userId: string } | null>({ userId: 'u1' });
    TestBed.configureTestingModule({
      providers: [
        {
          provide: AuthService,
          useValue: {
            state,
            currentUser,
            reached: () => after.state !== 'unknown',
            loadCurrentUser: () =>
              defer(() => {
                state.set(after.state);
                currentUser.set(after.userId ? { userId: after.userId } : null);
                return of(void 0);
              }),
          },
        },
        { provide: Router, useValue: { url } },
        { provide: PAGE_NAVIGATOR, useValue: (to: string) => went.push(to) },
        { provide: PAGE_RELOAD, useValue: () => reloads++ },
      ],
    });
    return TestBed.inject(SessionOverService);
  };

  it('sends the person to sign in, once, and remembers where they were', () => {
    const over = build('/apps/a1?tab=logs', { state: 'out' });
    over.end();
    over.end();
    expect(went).toEqual(['/login?redirect=%2Fapps%2Fa1%3Ftab%3Dlogs']);
  });

  it('never sends the sign-in pages to sign in', () => {
    for (const url of ['/login?redirect=%2F', '/auth/callback?code=c', '/try']) {
      TestBed.resetTestingModule();
      build(url, { state: 'out' }).end();
      expect(went).toEqual([]);
    }
  });

  it('stays when the API confirms the session', async () => {
    const over = build('/apps', { state: 'in', userId: 'u1' });
    expect(await over.confirm()).toBe('in');
    expect(went).toEqual([]);
    expect(reloads).toBe(0);
  });

  it('stays when nobody answers', async () => {
    const over = build('/apps', { state: 'unknown', userId: 'u1' });
    expect(await over.confirm()).toBe('unknown');
    expect(went).toEqual([]);
  });

  it('starts over when somebody else is signed in now', async () => {
    const over = build('/apps', { state: 'in', userId: 'u2' });
    await over.confirm();
    expect(reloads).toBe(1);
  });
});
