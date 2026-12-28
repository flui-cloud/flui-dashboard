import { DestroyRef, Injectable, Injector, effect, inject } from '@angular/core';
import { PAGE_RELOAD } from '../utils/page-navigator';
import { AuthService } from './auth.service';

const CHANNEL = 'flui:sign-in';

/**
 * The cookie belongs to the browser, not to the tab: signing out or changing
 * account in one tab changes every other one. The others start over instead of
 * showing one person's data while acting as another.
 */
@Injectable({ providedIn: 'root' })
export class SessionWatchService {
  private readonly auth = inject(AuthService);
  private readonly reload = inject(PAGE_RELOAD);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);

  start(): void {
    const tabs = 'BroadcastChannel' in globalThis ? new BroadcastChannel(CHANNEL) : null;
    let told: string | null = null;
    // A visit is held by its own tab, whoever is signed in elsewhere.
    const announce = effect(
      () => {
        const user = this.auth.currentUser()?.userId ?? null;
        if (this.auth.holdsToken()) return;
        if (user !== told && (user || told)) tabs?.postMessage(user);
        told = user;
      },
      { injector: this.injector },
    );
    if (tabs) {
      tabs.onmessage = (event: MessageEvent<string | null>) => {
        const mine = this.auth.currentUser()?.userId ?? null;
        if (mine && mine !== event.data && !this.auth.holdsToken()) this.reload();
      };
    }

    // The back button can show a page exactly as it was left, person included.
    const onShow = (event: PageTransitionEvent) => {
      if (event.persisted) this.reload();
    };
    window.addEventListener('pageshow', onShow);
    this.destroyRef.onDestroy(() => {
      announce.destroy();
      tabs?.close();
      window.removeEventListener('pageshow', onShow);
    });
  }
}
