import { Component, input, output } from '@angular/core';
import { VERSION_SOURCES, VersionChoice, VersionChoices, VersionSource } from '../data/copy-draft';

const CURRENT: VersionChoice = { from: 'current', ref: '' };

export interface ChosenVersion {
  readonly component: string;
  readonly choice: VersionChoice;
}

/** One line per component: which version of it, and the name of that version. */
@Component({
  selector: 'app-copy-versions-editor',
  template: `
    <ul class="divide-y divide-fl-border-subtle text-fl-body">
      @for (component of components(); track component) {
        @let choice = choiceOf(component);
        <li
          class="flex flex-col gap-2 px-4 py-2.5 sm:flex-row sm:items-center"
          data-testid="copy-version"
        >
          <span class="min-w-0 truncate font-medium sm:w-48">{{ component }}</span>
          <span class="flex min-w-0 flex-1 flex-wrap items-center gap-2">
            <span class="fl-select-wrap">
              <select
                class="fl-select fl-select--sm"
                [attr.aria-label]="'Version of ' + component"
                [disabled]="disabled()"
                (change)="pick(component, $event)"
              >
                @for (source of sources; track source.from) {
                  <option [value]="source.from" [selected]="source.from === choice.from">
                    {{ source.from === 'current' ? currentLabel() : source.label }}
                  </option>
                }
              </select>
            </span>
            @if (choice.from !== 'current') {
              <span class="fl-input min-w-40 flex-1">
                <input
                  autocomplete="off"
                  spellcheck="false"
                  [attr.aria-label]="'Name of the version of ' + component"
                  [placeholder]="exampleOf(choice.from)"
                  [disabled]="disabled()"
                  [value]="choice.ref"
                  (input)="live() && write(component, $event)"
                  (change)="write(component, $event)"
                />
              </span>
            }
          </span>
        </li>
      }
    </ul>
  `,
})
export class CopyVersionsEditor {
  readonly components = input.required<readonly string[]>();
  readonly choices = input.required<VersionChoices>();
  readonly currentLabel = input('What it runs now');
  readonly disabled = input(false);
  /** Tells every keystroke, where nothing is asked to Flui for each of them. */
  readonly live = input(false);
  readonly chosen = output<ChosenVersion>();

  protected readonly sources = VERSION_SOURCES;

  protected choiceOf(component: string): VersionChoice {
    return this.choices()[component] ?? CURRENT;
  }

  protected exampleOf(from: VersionSource): string {
    return VERSION_SOURCES.find((s) => s.from === from)?.example ?? '';
  }

  protected pick(component: string, event: Event): void {
    const from = (event.target as HTMLSelectElement).value as VersionSource;
    this.chosen.emit({ component, choice: { from, ref: '' } });
  }

  protected write(component: string, event: Event): void {
    const ref = (event.target as HTMLInputElement).value;
    this.chosen.emit({ component, choice: { ...this.choiceOf(component), ref } });
  }
}
