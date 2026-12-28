import { Component, computed, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { OperatorDto } from '../../../core/api/model/operatorDto';
import { ACTION_ICONS, percent, stateOf } from '../../model/operators.models';
import { FlButton } from '../../../ui/primitives/button';
import { FlIcon } from '../../../ui/primitives/icon';
import { OPERATOR_ICONS } from './operator-icons';

const LABELS: Record<string, string> = {
  restart: 'Restart',
  start: 'Start',
  copies: 'Copies',
  rollback: 'Go back',
  memory: 'Memory',
};

@Component({
  selector: 'app-operator-card',
  imports: [RouterLink, FlButton, FlIcon],
  providers: [OPERATOR_ICONS],
  host: { class: 'fl-card', 'data-testid': 'operator' },
  template: `
    <div class="fl-card__top">
      <span class="fl-disc fl-disc--{{ state().tone }}">
        <fl-icon
          [name]="state().icon"
          [size]="20"
          [class.is-turning]="state().tone === 'progress'"
        />
      </span>
      <span class="min-w-0 flex-1">
        <span class="fl-card__name">{{ operator().name }}</span>
        <span class="text-fl-caption text-fl-ink-muted" data-testid="state">{{
          state().label
        }}</span>
      </span>
      <a
        flButton="ghost"
        [iconOnly]="true"
        [routerLink]="['/operators', operator().id]"
        [attr.aria-label]="'Change ' + operator().name"
      >
        <fl-icon name="lucidePencil" />
      </a>
    </div>

    <div class="flex flex-wrap gap-2">
      @for (place of places(); track place.id) {
        <span class="fl-can"><fl-icon name="lucidePackage" [size]="14" />{{ place.name }}</span>
      }
    </div>
    <div class="flex flex-wrap gap-2" aria-label="What it may ask for">
      @for (action of operator().actions; track action) {
        <span class="fl-can"
          ><fl-icon [name]="icons[action] ?? 'lucideZap'" [size]="14" />{{
            labels[action] ?? action
          }}</span
        >
      } @empty {
        <span class="fl-can"><fl-icon name="lucideEye" [size]="14" />Looks only</span>
      }
    </div>

    <div class="flex flex-col gap-2">
      @for (gauge of gauges(); track gauge.label) {
        <div class="fl-gauge">
          <fl-icon [name]="gauge.icon" [size]="14" />
          <span
            class="fl-bar"
            role="meter"
            aria-valuemin="0"
            aria-valuemax="100"
            [attr.aria-valuenow]="gauge.percent"
            [attr.aria-label]="gauge.label"
            ><span [style.width.%]="gauge.percent"></span
          ></span>
          <span class="fl-num">{{ gauge.text }}</span>
        </div>
      }
    </div>

    <div class="flex gap-2">
      @if (operator().suspendedReason) {
        <button
          flButton="primary"
          class="flex-1"
          type="button"
          [disabled]="busy()"
          (click)="resume.emit()"
          data-testid="resume"
        >
          <fl-icon name="lucidePlay" />Resume
        </button>
      } @else {
        <button
          flButton="primary"
          class="flex-1"
          type="button"
          [disabled]="busy() || operator().working"
          (click)="look.emit()"
          data-testid="look"
        >
          <fl-icon name="lucideSearch" />Look now
        </button>
        <button
          flButton
          type="button"
          [disabled]="busy()"
          (click)="suspend.emit()"
          data-testid="suspend"
        >
          <fl-icon name="lucidePause" />Pause
        </button>
      }
    </div>
  `,
})
export class OperatorCardComponent {
  readonly operator = input.required<OperatorDto>();
  readonly busy = input(false);

  readonly look = output<void>();
  readonly suspend = output<void>();
  readonly resume = output<void>();

  protected readonly icons = ACTION_ICONS;
  protected readonly labels = LABELS;
  protected readonly state = computed(() => stateOf(this.operator()));
  protected readonly places = computed(() => [
    ...this.operator().applications,
    ...this.operator().projects,
  ]);
  protected readonly gauges = computed(() => {
    const { today, limits } = this.operator();
    const tokens = percent(today.tokens, limits.tokensPerDay);
    return [
      {
        icon: 'lucideSearch',
        label: 'Runs used today',
        percent: percent(today.runs, limits.runsPerDay),
        text: `${today.runs}/${limits.runsPerDay}`,
      },
      { icon: 'lucideZap', label: 'AI used today', percent: tokens, text: `${tokens}%` },
    ];
  });
}
