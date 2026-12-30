import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LogEvent, eventIcon, eventTone, sayMoment } from '../../features/model/log.models';
import { FlIcon } from '../../ui/primitives/icon';
import { eventScreen } from '../model/event-screen';
import { PHONE_ICONS } from './icons';

/** Something that happened, and the screen that tells more, when there is one. */
@Component({
  selector: 'app-log-event',
  imports: [NgTemplateOutlet, RouterLink, FlIcon],
  providers: [PHONE_ICONS],
  host: { style: 'display: block' },
  template: `
    <ng-template #inside>
      <fl-icon
        [name]="icon()"
        [size]="20"
        [class.fa-bad]="tone() === 'bad'"
        [class.fa-warn]="tone() === 'warn'"
      />
      <span class="fa-line__text">
        <span class="fa-happened">{{ named() ? event().title : event().short }}</span>
        <span class="fa-line__note">{{ note() }}</span>
      </span>
    </ng-template>
    @if (way(); as to) {
      <a
        class="fa-line fa-line--tall"
        [routerLink]="to.link"
        [queryParams]="to.query"
        data-testid="event"
      >
        <ng-container [ngTemplateOutlet]="inside" />
        <fl-icon name="lucideChevronRight" [size]="18" />
      </a>
    } @else {
      <div class="fa-line fa-line--tall fa-line--still" data-testid="event">
        <ng-container [ngTemplateOutlet]="inside" />
      </div>
    }
  `,
})
export class PhoneLogEvent {
  readonly event = input.required<LogEvent>();
  /** With the name of whom it happened to, where that is not known already. */
  readonly named = input(true);

  protected readonly icon = computed(() => eventIcon(this.event()));
  protected readonly tone = computed(() => eventTone(this.event()));
  protected readonly way = computed(() => eventScreen(this.event()));
  protected readonly note = computed(() => {
    const { at, detail } = this.event();
    return [sayMoment(at, Date.now(), false), detail].filter(Boolean).join(' · ');
  });
}
