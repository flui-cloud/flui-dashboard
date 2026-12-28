import { Component, input, output } from '@angular/core';
import { FlButton } from '../../../ui/primitives/button';
import { FlIcon } from '../../../ui/primitives/icon';
import { ScreenSignIn } from '../../model/workspaces.models';
import { WORKSPACE_ICONS } from './workspace-icons';

/**
 * The sign-in a program shows as text, as things to press. Flui opens the
 * page and hands over what the person copied; it keeps neither.
 */
@Component({
  selector: 'app-workspace-sign-in',
  imports: [FlButton, FlIcon],
  providers: [WORKSPACE_ICONS],
  host: { class: 'fl-term__sign-in', role: 'group', 'aria-label': 'Sign in' },
  template: `
    @if (page().code; as code) {
      <button flButton type="button" (click)="copied.emit(code)" data-testid="sign-in-code">
        <fl-icon name="lucideCopy" [size]="18" />{{ code }}
      </button>
    }
    <a
      flButton="primary"
      [href]="page().address"
      target="_blank"
      rel="noopener noreferrer"
      data-testid="sign-in-open"
      ><fl-icon name="lucideExternalLink" [size]="18" /><span class="truncate"
        >Open {{ page().host }}</span
      ></a
    >
    @if (page().wantsCode) {
      <button
        flButton
        type="button"
        [disabled]="!open()"
        (click)="paste.emit()"
        data-testid="sign-in-paste"
      >
        <fl-icon name="lucideClipboardPaste" [size]="18" />Paste code
      </button>
    }
    <button
      type="button"
      class="fl-term__key"
      aria-label="Hide"
      (click)="hidden.emit()"
      data-testid="sign-in-hide"
    >
      <fl-icon name="lucideX" [size]="18" />
    </button>
  `,
})
export class WorkspaceSignInComponent {
  readonly page = input.required<ScreenSignIn>();
  readonly open = input(false);
  readonly copied = output<string>();
  readonly paste = output<void>();
  readonly hidden = output<void>();
}
