import { Component, computed, input } from '@angular/core';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlDetails } from '../../../ui/patterns/details';
import { stoppedText } from '../data/original-stopped';
import type { RealData } from '../data/real-data';

/** For as long as the original does not answer because of a copy. */
@Component({
  selector: 'app-original-stopped',
  imports: [FlAlert, FlDetails],
  template: `
    @if (shown(); as said) {
      <fl-alert tone="error" [title]="said.title" data-testid="original-stopped">
        {{ said.text }}
        <fl-details about="on the original that is stopped" [items]="[said.more]" />
      </fl-alert>
    }
  `,
  host: { class: 'block empty:hidden' },
})
export class OriginalStopped {
  readonly stopped = input.required<RealData['originalStopped'] | undefined>();

  protected readonly shown = computed(() => {
    const stopped = this.stopped();
    return stopped ? stoppedText(stopped) : null;
  });
}
