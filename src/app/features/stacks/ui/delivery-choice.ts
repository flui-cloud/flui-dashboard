import { Component, model } from '@angular/core';
import type { Delivery } from '../data/previews-draft';

/** How a change to a workflow gets into the repository. */
@Component({
  selector: 'app-delivery-choice',
  template: `
    <fieldset data-testid="delivery">
      <legend class="sr-only">How the workflow changes in the repository</legend>
      <div class="grid gap-3 md:grid-cols-2">
        @for (option of options; track option.value) {
          <label class="fl-radiocard">
            <input
              type="radio"
              name="delivery"
              [checked]="delivery() === option.value"
              (change)="delivery.set(option.value)"
            />
            <span class="fl-radiocard__text"
              ><span class="fl-radiocard__title">{{ option.title }}</span
              ><span class="fl-radiocard__desc">{{ option.what }}</span></span
            >
          </label>
        }
      </div>
    </fieldset>
  `,
})
export class DeliveryChoice {
  readonly delivery = model.required<Delivery>();
  protected readonly options: readonly { value: Delivery; title: string; what: string }[] = [
    { value: 'push', title: 'Commit it directly', what: 'On the branch of the repository.' },
    {
      value: 'pull-request',
      title: 'Open a pull request',
      what: 'It counts once somebody merges it.',
    },
  ];
}
