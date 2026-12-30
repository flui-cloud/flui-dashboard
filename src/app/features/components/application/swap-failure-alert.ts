import {
  Component,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  input,
  output,
} from '@angular/core';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlDetails } from '../../../ui/patterns/details';
import { FlButton } from '../../../ui/primitives/button';
import { SwapEnd, SwapFailure } from '../../model/volume-swap';

const WORDS: Record<SwapEnd, { title: string; todo?: string }> = {
  unfinished: { title: 'Do not start the database: it may be without its data' },
  'restored-in-use': {
    title: 'The restored data is in use, and the data from before is kept',
    todo: 'Check that the database runs.',
  },
  'not-switched': {
    title: 'Not switched to the other volume',
    todo: 'Check that the application runs.',
  },
  unknown: {
    title: 'It is not known which data the application uses now',
    todo: 'Check it before you delete a volume.',
  },
};

/** How a switch of the volume of an application failed. It stays until it is closed or tried again. */
@Component({
  selector: 'app-swap-failure',
  imports: [FlAlert, FlDetails, FlButton],
  host: { class: 'block', 'data-testid': 'swap-failed' },
  template: `
    <fl-alert tone="error" [title]="words().title">
      {{ words().todo }}
      <fl-details [items]="said()" />
      <button alertActions flButton size="sm" type="button" (click)="closed.emit()">Close</button>
    </fl-alert>
  `,
})
export class SwapFailureAlert {
  readonly failure = input.required<SwapFailure>();
  readonly closed = output<void>();
  protected readonly words = computed(() => WORDS[this.failure().end]);
  protected readonly said = computed(() => {
    const { message } = this.failure();
    return message ? [message] : [];
  });

  constructor() {
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    afterNextRender(() => host.scrollIntoView({ block: 'nearest' }));
  }
}
