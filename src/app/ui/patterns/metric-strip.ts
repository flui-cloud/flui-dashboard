import { Component, computed, input } from '@angular/core';
import { provideIcons } from '@ng-icons/core';
import { lucideCircleCheck, lucideTriangleAlert } from '@ng-icons/lucide';
import { FlIcon } from '../primitives/icon';

export type MetricTone = 'default' | 'warning' | 'success';

@Component({
  selector: 'fl-metric-strip',
  host: { class: 'fl-metrics', role: 'group' },
  template: `<ng-content />`,
})
export class FlMetricStrip {}

@Component({
  selector: 'fl-metric, a[fl-metric]',
  imports: [FlIcon],
  providers: [provideIcons({ lucideTriangleAlert, lucideCircleCheck })],
  host: {
    class: 'fl-metric',
    '[class.fl-metric--warning]': 'tone() === "warning"',
    '[class.fl-metric--success]': 'tone() === "success"',
  },
  template: `
    <span class="fl-metric__label">{{ label() }}</span>
    <span class="fl-metric__value">
      @if (tone() === 'warning') {
        <fl-icon name="lucideTriangleAlert" />
      } @else if (tone() === 'success') {
        <fl-icon name="lucideCircleCheck" />
      }
      {{ value() }}
    </span>
    @if (caption()) {
      <span class="fl-metric__caption">{{ caption() }}</span>
    }
    @if (percent() !== null) {
      <span class="fl-bar fl-metric__bar" aria-hidden="true"
        ><span [style.width.%]="barWidth()" [class.is-warning]="tone() === 'warning'"></span
      ></span>
    }
  `,
})
export class FlMetric {
  readonly label = input.required<string>();
  readonly value = input.required<string | number>();
  readonly caption = input<string>();
  readonly tone = input<MetricTone>('default');
  /** A share of a limit, drawn as a bar under the caption. */
  readonly percent = input<number | null>(null);
  protected readonly barWidth = computed(() => Math.min(100, Math.max(0, this.percent() ?? 0)));
}
