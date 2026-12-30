import { Component, computed, input } from '@angular/core';
import { NOT_ON_NAMES, ShownNetwork, portsText } from '../data/instance-network';

/** The addresses an instance can reach, when they are a list. */
@Component({
  selector: 'app-listed-network',
  template: `
    @if (rows().length) {
      <ul class="flex flex-col gap-1 text-fl-body" data-testid="reaches">
        @for (row of rows(); track $index) {
          <li class="flex flex-wrap gap-x-4">
            <span class="fl-mono break-all">{{ row.address }}</span>
            <span class="text-fl-ink-muted">{{ row.ports }}</span>
          </li>
        }
      </ul>
      <p class="mt-1 text-fl-body-sm text-fl-ink-muted">{{ notOnNames }}</p>
    }
  `,
})
export class ListedNetwork {
  readonly network = input.required<Pick<ShownNetwork, 'addresses'>>();
  protected readonly notOnNames = NOT_ON_NAMES;
  protected readonly rows = computed(() =>
    (this.network().addresses ?? []).map(({ address, ports }) => ({
      address,
      ports: portsText(ports),
    })),
  );
}
