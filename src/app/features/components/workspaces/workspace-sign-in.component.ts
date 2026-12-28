import { Component, computed, input, output } from '@angular/core';
import { FlButton } from '../../../ui/primitives/button';
import { FlIcon } from '../../../ui/primitives/icon';
import { ScreenSignIn } from '../../model/workspaces.models';
import { WORKSPACE_ICONS } from './workspace-icons';

const HOST_MAX = 40;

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
      ><fl-icon name="lucideExternalLink" [size]="18" /><span class="fl-term__host"
        >Open {{ host() }}</span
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
  /** Cut at the start if at all: who a page belongs to is said at its end. */
  protected readonly host = computed(() => {
    const { host } = this.page();
    return host.length > HOST_MAX ? `…${host.slice(1 - HOST_MAX)}` : host;
  });
  readonly copied = output<string>();
  readonly paste = output<void>();
  readonly hidden = output<void>();
}
