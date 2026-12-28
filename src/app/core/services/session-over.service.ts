import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { PAGE_NAVIGATOR, PAGE_RELOAD } from '../utils/page-navigator';
import { AuthService, SignInState } from './auth.service';

/** Pages for somebody not signed in yet: sending them to sign in would loop, or lose the page. */
const SIGN_IN_PAGES = ['/login', '/auth/callback', '/try', '/get-app'];

/**
 * A session that ended elsewhere: signed out in another tab, revoked, run out.
 * The page is left for the sign-in one, so nothing of the person stays in
 * memory, and the address they were at comes back after signing in.
 */
@Injectable({ providedIn: 'root' })
export class SessionOverService {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly navigateAway = inject(PAGE_NAVIGATOR);
  private readonly reload = inject(PAGE_RELOAD);
  private left = false;

  end(): void {
    const at = this.router.url;
    if (this.left || SIGN_IN_PAGES.includes(at.split(/[?#]/)[0])) return;
    this.left = true;
    this.navigateAway(`/login?redirect=${encodeURIComponent(at)}`);
  }

  /**
   * One refused call may mean only that call: the API is asked before anybody is
   * sent away. `unknown` when nobody answered, whoever was signed in before.
   */
  async confirm(): Promise<SignInState> {
    const before = this.auth.currentUser()?.userId;
    await firstValueFrom(this.auth.loadCurrentUser());
    const state = this.auth.state();
    if (state === 'out') this.end();
    else if (before && before !== this.auth.currentUser()?.userId) this.reload();
    return this.auth.reached() ? state : 'unknown';
  }
}
