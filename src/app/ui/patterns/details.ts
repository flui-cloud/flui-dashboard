import { Component, input } from '@angular/core';

/** What only who asks for it reads: closed until it is opened, by hand or by keyboard. */
@Component({
  selector: 'fl-details',
  host: { class: 'block text-fl-body-sm', '[class.hidden]': 'items()?.length === 0' },
  template: `
    <details>
      <summary class="cursor-pointer py-1 text-fl-ink-muted">
        {{ label() }}
        @if (items()?.length; as count) {
          @if (count > 1) {
            ({{ count }})
          }
        }
        @if (about()) {
          <span class="fl-sr">{{ about() }}</span>
        }
      </summary>
      <div class="pb-1 select-text [overflow-wrap:anywhere]">
        @if (items(); as lines) {
          @if (lines.length === 1) {
            <p>{{ lines[0] }}</p>
          } @else {
            <ul class="flex list-disc flex-col gap-1.5 pl-4">
              @for (line of lines; track $index) {
                <li>{{ line }}</li>
              }
            </ul>
          }
        }
        <ng-content />
      </div>
    </details>
  `,
})
export class FlDetails {
  readonly label = input('Details');
  /** What it is about, for whoever hears the label alone. */
  readonly about = input<string>();
  /** Texts to list as they are. With none there is nothing to open. */
  readonly items = input<readonly string[]>();
}
