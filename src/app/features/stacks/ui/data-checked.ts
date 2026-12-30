import { Component, input, model, output } from '@angular/core';
import { FlButton } from '../../../ui/primitives/button';

/** Flui cannot check the data by itself: a person says it is good, and only then it goes on. */
@Component({
  selector: 'app-data-checked',
  imports: [FlButton],
  template: `
    <label class="fl-check">
      <input
        type="checkbox"
        [checked]="checked()"
        (change)="checked.set($any($event.target).checked)"
        data-testid="data-checked"
      />
      I looked at its data and it is good
    </label>
    <button
      flButton
      size="sm"
      type="button"
      [disabled]="!checked() || working()"
      (click)="go.emit()"
      data-testid="go-on"
    >
      {{ action() }}
    </button>
  `,
  host: { class: 'flex flex-wrap items-center gap-3' },
})
export class DataChecked {
  readonly checked = model(false);
  readonly working = input(false);
  readonly action = input('Try again');
  readonly go = output<void>();
}
