import { Component, computed, inject, input, output } from '@angular/core';
import { NotificationTopicDto } from '../../core/api/model/notificationTopicDto';
import { ToldAbout } from '../../core/services/told-about';
import { FlIcon } from '../../ui/primitives/icon';
import { PHONE_ICONS } from './icons';
import { PhoneSheet } from './sheet';

/** Where one kind of news reaches the person. What is touched is saved at once. */
@Component({
  selector: 'app-notify-topic',
  imports: [FlIcon, PhoneSheet],
  providers: [PHONE_ICONS],
  template: `
    @if (topic(); as one) {
      <app-sheet [title]="one.label" (closed)="closed.emit()">
        <p class="fa-muted fa-told__hint">{{ told.unheard(one) ?? one.hint }}</p>
        @if (told.problem(); as said) {
          <p class="fa-note" role="alert">{{ said }}</p>
        }
        <div class="fa-line">
          <fl-icon name="lucideSmartphone" [size]="20" />
          <span class="fa-line__text">Tell my devices</span>
          <button
            type="button"
            role="switch"
            class="fa-switch"
            aria-label="Tell my devices"
            [attr.aria-checked]="one.devices"
            (click)="told.onDevices(one, !one.devices)"
            data-testid="on-devices"
          ></button>
        </div>
        @if (one.byEmail) {
          <h3 class="fa-ticks__name">Email</h3>
          <ul class="fa-list" role="radiogroup" aria-label="Email">
            @for (how of told.emailsOf(one); track how.value) {
              <li>
                <label class="fa-tick">
                  <input
                    type="radio"
                    name="by-email"
                    [checked]="one.byEmail === how.value"
                    (change)="told.byEmail(one, how.value)"
                    [attr.data-testid]="'email-' + how.value"
                  />
                  <span class="fa-line__text">{{ how.label }}</span>
                  <span class="fa-tick__note">{{ how.note }}</span>
                </label>
              </li>
            }
          </ul>
        }
        <button
          sheetFoot
          type="button"
          class="fa-btn"
          (click)="closed.emit()"
          data-testid="topic-done"
        >
          Done
        </button>
      </app-sheet>
    }
  `,
})
export class PhoneNotifyTopic {
  protected readonly told = inject(ToldAbout);
  readonly name = input.required<NotificationTopicDto.TopicEnum>();
  readonly closed = output<void>();
  protected readonly topic = computed(() =>
    this.told.topics().find(({ topic }) => topic === this.name()),
  );
}
