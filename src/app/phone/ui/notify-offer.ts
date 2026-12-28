import { Component, OnInit, computed, effect, inject } from '@angular/core';
import { PushService } from '../../core/services/push.service';
import { SandboxService } from '../../core/services/sandbox.service';
import { storedSignal } from '../../core/state/stored-signal';
import { FlIcon } from '../../ui/primitives/icon';
import { PHONE_ICONS } from './icons';

/** Asked once on a phone: whether to be told. Either answer puts it away for good. */
@Component({
  selector: 'app-notify-offer',
  imports: [FlIcon],
  providers: [PHONE_ICONS],
  host: { style: 'display: contents' },
  template: `
    @if (shown()) {
      <section class="fa-card" aria-label="Notifications" data-testid="notify-offer">
        <div class="fa-line" style="min-height: 44px; padding: 0">
          <span class="fa-disc"><fl-icon name="lucideBell" [size]="16" /></span>
          <span class="fa-line__text fa-line__name--strong">Know when something needs you</span>
        </div>
        @if (push.problem(); as said) {
          <p class="fa-note" role="alert">{{ said }}</p>
        }
        <div class="fa-card__acts">
          <button
            type="button"
            class="fa-btn fa-btn--soft fa-btn--grow"
            (click)="answered.set(true)"
            data-testid="notify-no"
          >
            Not now
          </button>
          <button
            type="button"
            class="fa-btn fa-btn--grow"
            [disabled]="push.busy()"
            (click)="push.turnOn()"
            data-testid="notify-yes"
          >
            Turn on
          </button>
        </div>
      </section>
    }
  `,
})
export class NotifyOffer implements OnInit {
  private readonly sandbox = inject(SandboxService);
  protected readonly push = inject(PushService);
  protected readonly answered = storedSignal('notify-offer-answered', false);
  protected readonly shown = computed(
    () =>
      !this.answered() &&
      !this.sandbox.visitor() &&
      this.push.known() &&
      this.push.status() === 'off',
  );

  constructor() {
    effect(() => {
      if (this.push.status() === 'on') this.answered.set(true);
    });
  }

  ngOnInit(): void {
    if (!this.answered() && !this.sandbox.visitor()) void this.push.look().catch(() => undefined);
  }
}
