import { Component, computed, input } from '@angular/core';
import { FlPanel } from '../../../ui/patterns/panel';
import type { ModelAccess, ModelUse } from '../data/models.service';
import { atItsLimit, grouped, monthAside, requestsText, usedPercent } from '../data/model-view';

const NEAR = 80;

@Component({
  selector: 'app-models-month',
  imports: [FlPanel],
  template: `
    <fl-panel title="This month" data-testid="this-month">
      @if (!counted()) {
        <p class="text-fl-body-sm text-fl-ink-muted">
          {{ access().state === 'ready' ? 'The count cannot be read now' : 'Nothing counted yet' }}
        </p>
      } @else {
        <div class="flex flex-col gap-2">
          <div class="flex flex-wrap items-baseline justify-between gap-x-3">
            <span class="text-fl-heading font-semibold tabular-nums">{{ used() }}</span>
            <span class="text-fl-body-sm tabular-nums text-fl-ink-muted">{{ aside() }}</span>
          </div>
          @if (percent(); as percent) {
            <div
              class="fl-usage"
              [class.fl-usage--critical]="full()"
              [class.fl-usage--warning]="!full() && percent >= near"
            >
              <span
                class="fl-bar"
                role="meter"
                aria-label="Tokens of this month"
                aria-valuemin="0"
                aria-valuemax="100"
                [attr.aria-valuenow]="percent"
                ><span [style.width.%]="percent"></span
              ></span>
            </div>
          }
          @if (full()) {
            <p class="text-fl-body-sm text-fl-ink">
              At its limit: its questions are refused until the count starts again.
            </p>
          }
          @if (use()) {
            <p class="text-fl-caption tabular-nums text-fl-ink-muted">{{ requests() }}</p>
          }
        </div>
      }
    </fl-panel>
  `,
})
export class AppModelsMonth {
  readonly access = input.required<ModelAccess>();
  readonly use = input<readonly ModelUse[] | null>(null);
  protected readonly near = NEAR;
  protected readonly counted = computed(() => typeof this.access().usedThisMonth === 'number');
  protected readonly used = computed(() => grouped(this.access().usedThisMonth ?? 0));
  protected readonly aside = computed(() => monthAside(this.access()));
  protected readonly percent = computed(() => usedPercent(this.access()));
  protected readonly full = computed(() => atItsLimit(this.access()));
  protected readonly requests = computed(() => requestsText(this.use() ?? []));
}
