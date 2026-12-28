import { Injectable, computed, isDevMode, signal } from '@angular/core';
import { workerHere } from '../utils/push-device';

interface InstallQuestion extends Event {
  prompt(): Promise<unknown>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

/** Flui on the home screen. A browser that cannot do it loses nothing else. */
@Injectable({ providedIn: 'root' })
export class AppInstallService {
  private readonly question = signal<InstallQuestion | null>(null);
  /** This page is the app itself, not a browser showing it. */
  readonly openedAsApp = opensAsApp();
  private readonly _installed = signal(this.openedAsApp);

  readonly installed = this._installed.asReadonly();
  /** The browser has its own question to ask. */
  readonly canAsk = computed(() => !!this.question() && !this._installed());
  /** An iPhone or iPad, where a person adds it by hand from the share menu. */
  readonly byHand = computed(() => isApple() && !this._installed());
  readonly needsHomeScreen = this.byHand;

  start(): void {
    globalThis.addEventListener('beforeinstallprompt', (event) => {
      event.preventDefault();
      this.question.set(event as InstallQuestion);
    });
    globalThis.addEventListener('appinstalled', () => {
      this.question.set(null);
      this._installed.set(true);
    });
    if (!isDevMode()) void this.keepFiles().catch(() => undefined);
  }

  async ask(): Promise<void> {
    const question = this.question();
    if (!question) return;
    this.question.set(null);
    await question.prompt();
    await question.userChoice;
  }

  private async keepFiles(): Promise<void> {
    if (!('serviceWorker' in navigator)) return;
    await navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' });
    await navigator.serviceWorker.ready;
    const files = performance.getEntriesByType('resource').map((entry) => entry.name);
    (await workerHere())?.active?.postMessage({ keep: files });
  }
}

function opensAsApp(): boolean {
  return (
    globalThis.matchMedia?.('(display-mode: standalone)').matches ||
    (navigator as { standalone?: boolean }).standalone === true
  );
}

function isApple(): boolean {
  const { userAgent, maxTouchPoints } = navigator;
  return /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
}
