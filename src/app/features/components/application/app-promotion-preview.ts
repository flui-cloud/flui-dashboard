import { Component, computed, input, model } from '@angular/core';
import { PromotionPreviewDto } from '../../../core/api/model/promotionPreviewDto';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlKeyValue, FlKvItem } from '../../../ui/patterns/key-value';
import { versionWords } from './app-promotion';

/** What releasing the version of another application would change, or why it cannot be done. */
@Component({
  selector: 'app-promotion-preview',
  imports: [FlAlert, FlKeyValue, FlKvItem],
  template: `
    @let what = plan();
    <fl-key-value data-testid="promotion-preview">
      <fl-kv-item [key]="what.to.name + ' runs now'">{{ words(what.to.version) }}</fl-kv-item>
      <fl-kv-item key="It would run">{{ words(what.from.version) }}</fl-kv-item>
    </fl-key-value>
    @if (!what.possible) {
      <fl-alert tone="error" title="It cannot be promoted" data-testid="promotion-refused">
        @for (refusal of what.refusals; track refusal.code) {
          <span class="block">{{ refusal.message }}</span>
        }
      </fl-alert>
    } @else {
      <p>Only the image changes. {{ what.to.name }} keeps its own {{ kept() }}.</p>
      @if (different().length) {
        <div class="text-fl-body-sm" data-testid="promotion-differences">
          <p class="font-medium">Still different afterwards</p>
          @for (line of different(); track line.what) {
            <p class="break-words">
              {{ line.what }}: <span class="text-fl-ink-secondary">{{ line.names }}</span>
            </p>
          }
        </div>
      }
      @for (warning of warnings() ?? what.warnings; track warning) {
        <p class="text-fl-warning">{{ warning }}</p>
      }
      @if (what.confirmation; as question) {
        <label class="fl-check">
          <input
            type="checkbox"
            [checked]="accepted()"
            [disabled]="disabled()"
            (change)="accepted.set($any($event.target).checked)"
            data-testid="promotion-accept"
          />
          <span>{{ question.message }} Promote it anyway.</span>
        </label>
      }
    }
  `,
  host: { class: 'flex flex-col gap-3' },
})
export class AppPromotionPreview {
  readonly plan = input.required<PromotionPreviewDto>();
  /** In place of those of the preview, where some of them do not hold. */
  readonly warnings = input<readonly string[] | null>(null);
  readonly disabled = input(false);
  readonly accepted = model(false);

  protected readonly words = versionWords;
  protected readonly kept = computed(() => this.plan().keeps.join(', '));
  protected readonly different = computed(() => {
    const { from, to, differences } = this.plan();
    return [
      { what: `Variables only ${from.name} has`, names: differences.variablesOnlyOnSource },
      { what: `Variables only ${to.name} has`, names: differences.variablesOnlyHere },
      { what: 'Settings', names: differences.settings },
    ]
      .filter(({ names }) => names.length)
      .map(({ what, names }) => ({ what, names: names.join(', ') }));
  });
}
