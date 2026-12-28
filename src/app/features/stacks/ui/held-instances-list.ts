import { Component, input } from '@angular/core';
import { FlStatus } from '../../../ui/primitives/status';
import { HeldInstance } from '../data/held-instances';
import { stateNamed } from '../data/instance-view';

@Component({
  selector: 'app-held-instances-list',
  imports: [FlStatus],
  template: `
    <ul class="m-0 flex max-h-60 list-none flex-col gap-1 overflow-y-auto p-0">
      @for (instance of held(); track instance.id) {
        @let state = stateOf(instance.state);
        <li class="flex flex-wrap items-center justify-between gap-2">
          <span class="min-w-0 break-words">{{ instance.name }}</span>
          <fl-status [tone]="state.tone" [label]="state.label" />
        </li>
      }
    </ul>
  `,
})
export class HeldInstancesList {
  readonly held = input.required<readonly HeldInstance[]>();
  protected readonly stateOf = stateNamed;
}
