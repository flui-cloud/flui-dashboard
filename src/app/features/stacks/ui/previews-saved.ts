import { Component, computed, input } from '@angular/core';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlPanel } from '../../../ui/patterns/panel';
import type { SavedSettings } from '../data/previews-view';

/** What is left for a person to do once the settings are saved. */
@Component({
  selector: 'app-previews-saved',
  imports: [FlAlert, FlPanel],
  template: `
    @if (saved().problem; as problem) {
      <fl-alert tone="error" title="The previews need attention">{{ problem }}</fl-alert>
    }
    @if (toMerge().length) {
      <fl-panel title="Merge these pull requests" [flush]="true">
        <p class="px-4 pt-3 pb-1 text-fl-body-sm text-fl-ink-muted">
          The change counts once somebody merges it.
        </p>
        <ul class="divide-y divide-fl-border-subtle text-fl-body">
          @for (change of toMerge(); track change.component) {
            <li class="flex flex-wrap gap-x-4 px-4 py-2.5" data-testid="to-merge">
              <span class="w-40 font-medium">{{ change.component }}</span>
              <a
                class="fl-link min-w-0 break-all"
                [href]="change.pullRequestUrl"
                target="_blank"
                rel="noopener"
                >{{ change.pullRequestUrl }}</a
              >
            </li>
          }
        </ul>
      </fl-panel>
    }
    @if (leftovers().length) {
      <fl-panel title="Take these out by hand">
        <ul class="flex list-disc flex-col gap-1.5 pl-4 text-fl-body" data-testid="leftovers">
          @for (left of leftovers(); track $index) {
            <li class="break-words">{{ left }}</li>
          }
        </ul>
      </fl-panel>
    }
    @if (saved().notes?.length) {
      <fl-panel title="Good to know">
        <ul
          class="flex list-disc flex-col gap-1.5 pl-4 text-fl-body-sm select-text [overflow-wrap:anywhere]"
        >
          @for (note of saved().notes; track $index) {
            <li>{{ note }}</li>
          }
        </ul>
      </fl-panel>
    }
  `,
  host: { class: 'fl-stack' },
})
export class PreviewsSaved {
  readonly saved = input.required<SavedSettings>();
  protected readonly toMerge = computed(() => this.saved().changed.filter((c) => c.pullRequestUrl));
  protected readonly leftovers = computed(() =>
    this.saved().changed.flatMap((c) => c.left.map((left) => `${c.component}: ${left}`)),
  );
}
