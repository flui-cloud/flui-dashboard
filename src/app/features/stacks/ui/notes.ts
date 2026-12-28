import { Component, input } from '@angular/core';
import { FlDetails } from '../../../ui/patterns/details';

/** What the API adds and only explains, closed. */
@Component({
  selector: 'app-notes',
  imports: [FlDetails],
  host: { class: 'block', '[class.hidden]': '!notes().length' },
  template: `<fl-details [label]="label()" [items]="notes()" />`,
})
export class Notes {
  readonly notes = input.required<readonly string[]>();
  readonly label = input('Good to know');
}
