import { Component, input, output } from '@angular/core';
import { FlDialogFocus } from '../../ui/overlays/dialog-focus';
import { FlIcon } from '../../ui/primitives/icon';
import { PHONE_ICONS } from './icons';

/** Something that comes up from the bottom of the screen, and goes away with a touch outside it. */
@Component({
  selector: 'app-sheet',
  imports: [FlDialogFocus, FlIcon],
  providers: [PHONE_ICONS],
  template: `
    <div
      class="fa-sheet"
      role="dialog"
      aria-modal="true"
      [attr.aria-label]="title()"
      flDialogFocus
      (dismissed)="closed.emit()"
      (click)="outside($event)"
    >
      <section class="fa-sheet__body fa-sheet__body--open" tabindex="-1" cdkFocusInitial>
        <header class="fa-sheet__head">
          <h2 class="fa-sheet__title">{{ title() }}</h2>
          <button
            type="button"
            class="fa-round fa-round--soft"
            aria-label="Close"
            (click)="closed.emit()"
            data-testid="close"
          >
            <fl-icon name="lucideX" [size]="20" />
          </button>
        </header>
        <div class="fa-sheet__room"><ng-content /></div>
        <ng-content select="[sheetFoot]" />
      </section>
    </div>
  `,
})
export class PhoneSheet {
  readonly title = input.required<string>();
  readonly closed = output<void>();

  /** Not written in the template: there a false would cancel the touch, and a box would not tick. */
  protected outside(event: Event): void {
    if (event.target === event.currentTarget) this.closed.emit();
  }
}
