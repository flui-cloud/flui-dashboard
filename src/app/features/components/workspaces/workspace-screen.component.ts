import { Component, computed, input, output } from '@angular/core';
import { FlDialogFocus } from '../../../ui/overlays/dialog-focus';
import { FlButton } from '../../../ui/primitives/button';
import { FlIcon } from '../../../ui/primitives/icon';
import { WORKSPACE_ICONS } from './workspace-icons';

/** The screen as plain text, which a finger can select, and the addresses on it as buttons. */
@Component({
  selector: 'app-workspace-screen',
  imports: [FlDialogFocus, FlButton, FlIcon],
  providers: [WORKSPACE_ICONS],
  host: { class: 'fl-term__sheet' },
  template: `
    <div
      class="fl-term__sheet-body"
      role="dialog"
      aria-modal="true"
      [attr.aria-label]="typing() ? 'Paste here' : 'Copy from the screen'"
      flDialogFocus
      (dismissed)="closed.emit()"
    >
      @if (typing()) {
        <textarea
          #box
          class="fl-textarea fl-mono"
          rows="6"
          placeholder="Paste here"
          aria-label="Paste here"
          autocapitalize="off"
          spellcheck="false"
        ></textarea>
        <div class="flex gap-3">
          <button
            flButton="primary"
            class="fl-btn--touch flex-1 sm:flex-none"
            type="button"
            (click)="typed.emit(box.value)"
            data-testid="put"
          >
            <fl-icon name="lucideSquareTerminal" />Put in the terminal
          </button>
          <button flButton class="fl-btn--touch" type="button" (click)="closed.emit()">
            Cancel
          </button>
        </div>
      } @else {
        @for (link of shownLinks(); track link.address) {
          <div class="flex items-center gap-2" data-testid="link">
            <a
              flButton="primary"
              class="fl-btn--touch min-w-0 flex-1"
              [href]="link.address"
              target="_blank"
              rel="noopener noreferrer"
              ><fl-icon name="lucideExternalLink" /><span class="truncate">{{ link.host }}</span></a
            >
            <button
              flButton
              class="fl-btn--touch"
              [iconOnly]="true"
              type="button"
              [attr.aria-label]="'Copy the address of ' + link.host"
              (click)="copied.emit(link.address)"
            >
              <fl-icon name="lucideCopy" [size]="18" />
            </button>
          </div>
        }
        <pre class="fl-term__text" data-testid="screen-text">{{ text() }}</pre>
        <div class="flex gap-3">
          <button
            flButton
            class="fl-btn--touch flex-1 sm:flex-none"
            type="button"
            (click)="copied.emit(text())"
            data-testid="copy-all"
          >
            <fl-icon name="lucideCopy" />Copy all
          </button>
          <button
            flButton="ghost"
            class="fl-btn--touch"
            type="button"
            (click)="closed.emit()"
            data-testid="close"
          >
            Close
          </button>
        </div>
      }
    </div>
  `,
})
export class WorkspaceScreenComponent {
  readonly text = input.required<string>();
  readonly links = input<readonly string[]>([]);
  readonly typing = input(false);
  readonly copied = output<string>();
  readonly typed = output<string>();
  readonly closed = output<void>();

  protected readonly shownLinks = computed(() =>
    this.links()
      .slice(0, 3)
      .map((address) => ({ address, host: new URL(address).host })),
  );
}
