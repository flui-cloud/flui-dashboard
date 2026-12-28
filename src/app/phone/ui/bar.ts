import { Location } from '@angular/common';
import { Component, computed, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { MaskModeService } from '../../core/services/mask-mode.service';
import { SandboxService } from '../../core/services/sandbox.service';
import { userBadge } from '../../layout/console/user-badge';
import { FlIcon } from '../../ui/primitives/icon';
import { PHONE_ICONS } from './icons';

@Component({
  selector: 'app-me',
  imports: [RouterLink],
  template: `
    <a class="fa-round" routerLink="/account" aria-label="Account and settings" data-testid="me"
      ><span class="fa-avatar">{{ badge().initials }}</span></a
    >
  `,
})
export class PhoneMe {
  private readonly auth = inject(AuthService);
  private readonly mask = inject(MaskModeService);
  private readonly sandbox = inject(SandboxService);
  protected readonly badge = computed(() =>
    userBadge(this.auth.currentUser(), {
      masked: this.mask.enabled(),
      visitor: this.sandbox.visitor(),
    }),
  );
}

/** What is at the top of a screen: its name, the way back, and who is signed in. */
@Component({
  selector: 'app-bar',
  imports: [FlIcon, PhoneMe],
  providers: [PHONE_ICONS],
  host: { class: 'fa-bar', role: 'banner', '[class.fa-bar--big]': '!back()' },
  template: `
    @if (back()) {
      <button
        type="button"
        class="fa-round"
        aria-label="Back"
        (click)="goBack()"
        data-testid="back"
      >
        <fl-icon name="lucideChevronLeft" [size]="24" />
      </button>
    }
    <h1 class="fa-bar__title">{{ title() }}</h1>
    <span class="fa-bar__side">
      <ng-content />
      @if (!back()) {
        <app-me />
      }
    </span>
  `,
})
export class PhoneBar {
  private readonly location = inject(Location);
  private readonly router = inject(Router);

  readonly title = input('');
  /** Where Back leads when this screen was the first one opened. */
  readonly back = input<string | null>(null);

  protected goBack(): void {
    const opened = (this.location.getState() as { navigationId?: number } | null)?.navigationId;
    if ((opened ?? 1) > 1) this.location.back();
    else void this.router.navigateByUrl(this.back() ?? '/');
  }
}
