import { Component, computed, input, model } from '@angular/core';
import { PromotionPreviewDto } from '../../../core/api/model/promotionPreviewDto';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlDetails } from '../../../ui/patterns/details';
import { FlKeyValue, FlKvItem } from '../../../ui/patterns/key-value';
import { FlStatus } from '../../../ui/primitives/status';
import { Said } from '../../stacks/ui/said';
import { versionWords } from './app-promotion';
import { promotionWarnings } from './promotion-warnings';

/** What releasing the version of another application would change, or why it cannot be done. */
@Component({
  selector: 'app-promotion-preview',
  imports: [FlAlert, FlDetails, FlKeyValue, FlKvItem, FlStatus, Said],
  template: `
    @let what = plan();
    <fl-key-value data-testid="promotion-preview">
      <fl-kv-item key="Runs now">{{ words(what.to.version) }}</fl-kv-item>
      <fl-kv-item key="Would run">{{ words(what.from.version) }}</fl-kv-item>
    </fl-key-value>
    @if (!what.possible) {
      <fl-alert tone="error" title="It cannot be released" data-testid="promotion-refused">
        @for (refusal of what.refusals; track refusal.code) {
          <app-said [text]="refusal.message" />
        }
      </fl-alert>
    } @else {
      @if (warnings().length) {
        <div data-testid="promotion-warnings">
          <ul class="flex flex-col gap-1">
            @for (warning of warnings(); track $index) {
              <li [attr.data-testid]="'warning-' + warning.code">
                <fl-status class="fl-status--wrap" tone="warning" [label]="warning.title" />
              </li>
            }
          </ul>
          <fl-details [about]="'on the warnings of ' + what.to.name" [items]="says()" />
        </div>
      }
      <fl-details
        label="Only the image changes"
        [about]="'in ' + what.to.name"
        [items]="stays()"
        data-testid="promotion-stays"
      />
      @if (what.confirmation; as question) {
        <div>
          <label class="fl-check items-start">
            <input
              type="checkbox"
              [checked]="accepted()"
              [disabled]="disabled()"
              (change)="accepted.set($any($event.target).checked)"
              data-testid="promotion-accept"
            />
            <span>{{ asks() }}</span>
          </label>
          <fl-details
            class="ml-6"
            label="Why"
            about="this has to be agreed"
            [items]="[question.message]"
          />
        </div>
      }
    }
  `,
  host: { class: 'flex flex-col gap-3' },
})
export class AppPromotionPreview {
  readonly plan = input.required<PromotionPreviewDto>();
  /** Where the page itself says what was tried together and does not go with it. */
  readonly othersAreSaid = input(false);
  readonly disabled = input(false);
  readonly accepted = model(false);

  protected readonly words = versionWords;
  protected readonly warnings = computed(
    () => promotionWarnings(this.plan(), this.othersAreSaid()).inView,
  );
  protected readonly says = computed(() => this.warnings().flatMap(({ says }) => says));
  protected readonly stays = computed(() => {
    const { from, to, keeps, differences } = this.plan();
    const different = [
      { what: `Variables only ${from.name} has`, names: differences.variablesOnlyOnSource },
      { what: `Variables only ${to.name} has`, names: differences.variablesOnlyHere },
      { what: 'Settings that stay different', names: differences.settings },
    ].filter(({ names }) => names.length);
    return [
      `${to.name} keeps its own ${keeps.join(', ')}.`,
      ...different.map(({ what, names }) => `${what}: ${names.join(', ')}`),
    ];
  });
  protected readonly asks = computed(() => {
    const { from, confirmation } = this.plan();
    return confirmation?.code === 'BUILD_VALUES_UNKNOWN'
      ? `Release it, even if the image may hold addresses or keys of ${from.name}`
      : 'Release it anyway';
  });
}
