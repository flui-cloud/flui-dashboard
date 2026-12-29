import { Injectable, Injector, computed, effect, inject, signal, untracked } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AccountService } from '../api/api/account.service';
import { PushStateDto } from '../api/model/pushStateDto';
import {
  chosenHere,
  forgetThisDevice,
  rememberTold,
  toldHere,
  workerHere,
} from '../utils/push-device';
import { AppInstallService } from './app-install.service';
import { AuthService } from './auth.service';

/**
 * `install`: an iPhone tells only an app on its home screen.
 * `none`: this browser cannot be told; everything else works the same.
 */
export type PushStatus = 'none' | 'install' | 'blocked' | 'off' | 'on';

/** Being told on this device when the Inbox has something new. Flui works the same without. */
@Injectable({ providedIn: 'root' })
export class PushService {
  private readonly api = inject(AccountService);
  private readonly auth = inject(AuthService);
  private readonly install = inject(AppInstallService);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);

  private readonly state = signal<PushStateDto | null>(null);
  private readonly permission = signal(permissionNow());
  private readonly _busy = signal(false);
  private readonly _problem = signal<string | null>(null);

  readonly busy = this._busy.asReadonly();
  readonly problem = this._problem.asReadonly();
  /** Before it, `status` cannot tell off from on. */
  readonly known = computed(() => this.state() !== null);
  readonly everything = computed(() => this.state()?.everything ?? false);
  /** Notices say what they are about, on the locked screen too. */
  readonly names = computed(() => this.state()?.names ?? true);
  readonly status = computed<PushStatus>(() => {
    if (this.auth.holdsToken() || this.state()?.available === false) return 'none';
    if (!canBeTold()) return this.install.needsHomeScreen() ? 'install' : 'none';
    if (this.permission() === 'denied') return 'blocked';
    return this.state()?.on && this.permission() === 'granted' ? 'on' : 'off';
  });

  start(): void {
    let seen: string | null = null;
    effect(
      () => {
        const user = this.auth.currentUser()?.userId ?? null;
        if (!user || user === seen) return;
        seen = user;
        untracked(() => void this.keepUp(user).catch(() => undefined));
      },
      { injector: this.injector },
    );
    navigator.serviceWorker?.addEventListener('message', (event: MessageEvent) => {
      const path = (event.data as { open?: unknown } | null)?.open;
      if (typeof path === 'string' && /^\/inbox(\/|$)/.test(path)) {
        void this.router.navigateByUrl(path);
      }
    });
  }

  async look(): Promise<void> {
    this.permission.set(permissionNow());
    this.state.set(await firstValueFrom(this.api.pushControllerState()));
  }

  /** Only from a press: a browser asks its question at no other time. What is left out stays. */
  async turnOn(everything?: boolean, names?: boolean): Promise<void> {
    await this.trying('Notifications could not be turned on. Try again.', async () => {
      this.permission.set(await Notification.requestPermission());
      if (this.permission() !== 'granted') return;
      await this.look();
      const before = this.state()?.on
        ? this.state()
        : chosenHere(this.auth.currentUser()?.userId ?? '');
      await this.register(
        everything ?? before?.everything ?? false,
        names ?? before?.names ?? true,
      );
    });
  }

  async turnOff(): Promise<void> {
    await this.trying('Notifications are still on. Try again.', async () => {
      await firstValueFrom(this.api.pushControllerTurnOff());
      await forgetThisDevice();
      await this.look();
    });
  }

  async test(): Promise<void> {
    const wrong = 'The notification could not be sent. Try again in a minute.';
    await this.trying(wrong, async () => {
      const { sent } = await firstValueFrom(this.api.pushControllerTest());
      if (!sent) this._problem.set(wrong);
    });
  }

  /**
   * After a sign-in: the same person is told again on the browser they asked
   * for, anybody else finds nothing of who was here before.
   */
  private async keepUp(user: string): Promise<void> {
    const told = toldHere();
    if (!told || this.auth.holdsToken()) return;
    if (told.user !== user || permissionNow() !== 'granted') {
      await forgetThisDevice();
      return;
    }
    await this.look();
    const state = this.state();
    if (!state?.available) return;
    if (!state.on && state.browser === told.browser) await forgetThisDevice();
    else if (state.on) await this.register(state.everything, state.names);
    else await this.register(told.everything, told.names ?? true);
  }

  private async register(everything: boolean, names: boolean): Promise<void> {
    const state = this.state();
    const user = this.auth.currentUser()?.userId;
    const worker = await workerHere();
    if (!worker || !user || !state?.browser) throw new Error('nothing to register');
    const { endpoint, keys } = (await subscription(worker, state.publicKey)).toJSON();
    await firstValueFrom(
      this.api.pushControllerTurnOn({
        endpoint: endpoint ?? '',
        p256dh: keys?.['p256dh'] ?? '',
        auth: keys?.['auth'] ?? '',
        everything,
        names,
      }),
    );
    rememberTold({ user, browser: state.browser, everything, names });
    this.state.set({ ...state, on: true, everything, names });
  }

  private async trying(otherwise: string, work: () => Promise<void>): Promise<void> {
    if (this._busy()) return;
    this._busy.set(true);
    this._problem.set(null);
    try {
      await work();
    } catch (error) {
      const told = (error as { status?: number; error?: { message?: string } }) ?? {};
      this._problem.set((told.status === 400 && told.error?.message) || otherwise);
    } finally {
      this._busy.set(false);
    }
  }
}

function canBeTold(): boolean {
  return (
    globalThis.isSecureContext &&
    'serviceWorker' in navigator &&
    'PushManager' in globalThis &&
    'Notification' in globalThis
  );
}

function permissionNow(): NotificationPermission {
  return 'Notification' in globalThis ? Notification.permission : 'default';
}

/** An address made for another key belongs to an installation that is no more. */
async function subscription(
  worker: ServiceWorkerRegistration,
  publicKey: string,
): Promise<PushSubscription> {
  const key = bytesOf(publicKey);
  const kept = await worker.pushManager.getSubscription();
  if (kept) {
    const its = kept.options.applicationServerKey;
    if (its && same(new Uint8Array(its), key)) return kept;
    await kept.unsubscribe();
  }
  return worker.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
}

function bytesOf(base64url: string): Uint8Array<ArrayBuffer> {
  const text = atob(base64url.replaceAll('-', '+').replaceAll('_', '/'));
  return Uint8Array.from(text, (c) => c.codePointAt(0) ?? 0);
}

const same = (a: Uint8Array, b: Uint8Array) =>
  a.length === b.length && a.every((value, i) => value === b[i]);
