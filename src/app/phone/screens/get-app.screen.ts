import { Component, computed, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { provideIcons } from '@ng-icons/core';
import {
  lucideCheck,
  lucideDownload,
  lucideEllipsisVertical,
  lucideShare,
  lucideSquarePlus,
} from '@ng-icons/lucide';
import { AppInstallService } from '../../core/services/app-install.service';
import { LayoutService } from '../../core/services/layout.service';
import { PhoneCode } from '../../features/components/account/phone-code.component';
import { FlIcon } from '../../ui/primitives/icon';

interface Step {
  readonly icon: string;
  readonly says: string;
  readonly note?: string;
}

/** No page may do this on an iPhone: a person does it in the browser. */
const BY_HAND: readonly Step[] = [
  {
    icon: 'lucideShare',
    says: 'In the browser bar, tap Share',
    note: 'If you do not see it, tap the three dots first.',
  },
  { icon: 'lucideSquarePlus', says: 'Scroll down to Add to Home Screen' },
  { icon: 'lucideCheck', says: 'Open Flui from there and sign in' },
];
const FROM_THE_MENU: readonly Step[] = [
  { icon: 'lucideEllipsisVertical', says: 'In the browser bar, open the menu' },
  { icon: 'lucideDownload', says: 'Choose Install app', note: 'Or Add to Home screen.' },
  { icon: 'lucideCheck', says: 'Open Flui from there and sign in' },
];

/**
 * Where the code on the dashboard leads. Open to anybody and says nothing of
 * the installation: an app on an iPhone's home screen keeps its own sign-in, so
 * a person signs in once, there, and not here first.
 */
@Component({
  selector: 'app-get-app-screen',
  imports: [RouterLink, FlIcon, PhoneCode],
  providers: [
    provideIcons({
      lucideCheck,
      lucideDownload,
      lucideEllipsisVertical,
      lucideShare,
      lucideSquarePlus,
    }),
  ],
  host: { class: 'fa-get' },
  template: `
    <main class="fa-get__main">
      <img class="fa-get__mark" src="/icons/app-192.png" alt="" width="88" height="88" />
      @if (!inHand()) {
        <h1 class="fa-empty__title">Flui on your phone</h1>
        <app-phone-code />
      } @else if (install.installed()) {
        <h1 class="fa-empty__title">Flui is on your phone</h1>
        <p class="fa-empty__text">Open it from your home screen and sign in.</p>
      } @else {
        <h1 class="fa-empty__title">Put Flui on your home screen</h1>
        @if (install.canAsk()) {
          <button type="button" class="fa-btn fa-get__go" (click)="ask()" data-testid="install">
            Install
          </button>
        } @else {
          <ol class="fa-get__steps" data-testid="steps">
            @for (step of steps(); track step.says) {
              <li class="fa-get__step">
                <fl-icon [name]="step.icon" [size]="20" />
                <span>
                  {{ step.says }}
                  @if (step.note) {
                    <small class="fa-get__note">{{ step.note }}</small>
                  }
                </span>
              </li>
            }
          </ol>
        }
      }
    </main>
    @if (inHand()) {
      <a class="fa-btn fa-btn--plain" routerLink="/" data-testid="in-the-browser"
        >Continue in the browser</a
      >
    }
  `,
})
export class GetAppScreen {
  protected readonly install = inject(AppInstallService);
  private readonly layout = inject(LayoutService);
  private readonly touch = globalThis.matchMedia('(pointer: coarse)').matches;
  /** A tablet is as wide as a computer, and the app goes on it all the same. */
  protected readonly inHand = computed(() => this.layout.narrow() || this.touch);
  protected readonly steps = computed(() => (this.install.byHand() ? BY_HAND : FROM_THE_MENU));

  constructor() {
    if (this.install.openedAsApp) void inject(Router).navigateByUrl('/');
  }

  protected ask(): void {
    void this.install.ask();
  }
}
