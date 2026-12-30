import { Component, computed, input } from '@angular/core';
import { FlDetails } from '../../../ui/patterns/details';
import { parted } from '../data/notes';

/** What the API says, by its first sentence. The rest, which often tells what to do, is one press away. */
@Component({
  selector: 'app-said',
  imports: [FlDetails],
  host: { class: 'block [overflow-wrap:anywhere]' },
  template: `
    @if (of()) {
      <span class="font-medium">{{ of() }}:</span>
    }
    {{ said().first }}
    @if (said().rest) {
      <fl-details label="Details" [about]="'on: ' + (of() || said().first)">{{
        said().rest
      }}</fl-details>
    }
  `,
})
export class Said {
  readonly text = input.required<string>();
  /** What it is said of. */
  readonly of = input('');
  protected readonly said = computed(() => parted(this.text()));
}
