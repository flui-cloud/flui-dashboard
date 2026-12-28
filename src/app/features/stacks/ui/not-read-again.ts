import { Component, input, output } from '@angular/core';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlButton } from '../../../ui/primitives/button';

/** What is on screen was read before: reading it again did not work. */
@Component({
  selector: 'app-not-read-again',
  imports: [FlAlert, FlButton],
  template: `
    <fl-alert tone="warning" [title]="title()" data-testid="not-read-again">
      {{ reason() }}
      <button alertActions flButton size="sm" type="button" (click)="retry.emit()">
        Try again
      </button>
    </fl-alert>
  `,
  host: { class: 'block' },
})
export class NotReadAgain {
  readonly title = input('This may no longer be how it is now');
  readonly reason = input.required<string>();
  readonly retry = output<void>();
}
