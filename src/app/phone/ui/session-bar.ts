import { Component, computed, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { WORKSPACE_ICONS } from '../../features/components/workspaces/workspace-icons';
import { FlIcon } from '../../ui/primitives/icon';
import { spoken } from '../model/words';
import { programOf } from '../model/tasks';

export type SessionAct = 'copy' | 'paste' | 'text';

/** The top of a terminal on a phone; what is used less often opens over the screen. */
@Component({
  selector: 'app-session-bar',
  imports: [RouterLink, FlIcon],
  providers: [WORKSPACE_ICONS],
  host: { '(document:keydown.escape)': 'more.set(false)' },
  template: `
    <header class="fa-session__bar">
      <a class="fa-round" routerLink="/workspaces" aria-label="Back" data-testid="back"
        ><fl-icon name="lucideChevronLeft" [size]="24"
      /></a>
      <h1 class="fa-session__title">{{ title() }}</h1>
      <button
        type="button"
        class="fa-round"
        [attr.aria-label]="more() ? 'Close' : 'More'"
        [attr.aria-expanded]="more()"
        (click)="more.set(!more())"
        data-testid="more"
      >
        <fl-icon [name]="more() ? 'lucideX' : 'lucideEllipsis'" [size]="24" />
      </button>
    </header>
    @if (more()) {
      <div class="fa-session__pick" data-testid="session-more">
        @for (name of names(); track name) {
          <a
            [routerLink]="[]"
            [queryParams]="{ t: name }"
            [replaceUrl]="true"
            [attr.aria-current]="name === terminal() ? 'page' : null"
            (click)="more.set(false)"
            data-testid="tab"
            ><fl-icon name="lucideSquareTerminal" [size]="20" />{{ said(name) }}</a
          >
        }
        <a
          [routerLink]="[]"
          [queryParams]="{ t: fresh() }"
          [replaceUrl]="true"
          (click)="more.set(false)"
          data-testid="new-terminal"
          ><fl-icon name="lucidePlus" [size]="20" />New terminal</a
        >
        <button type="button" (click)="do('copy')" data-testid="copy">
          <fl-icon name="lucideCopy" [size]="20" />Copy from the screen
        </button>
        <button type="button" [disabled]="!open()" (click)="do('paste')" data-testid="paste">
          <fl-icon name="lucideClipboardPaste" [size]="20" />Paste
        </button>
        <button type="button" (click)="act.emit('text')" data-testid="text-size">
          <fl-icon name="lucideALargeSmall" [size]="20" />Text size
        </button>
        <a [routerLink]="['/workspaces', workspace()]" data-testid="to-workspace"
          ><fl-icon name="lucideSettings" [size]="20" />{{ workspaceName() }}</a
        >
      </div>
    }
  `,
})
export class SessionBar {
  readonly workspace = input.required<string>();
  readonly workspaceName = input('Workspace');
  readonly terminal = input.required<string>();
  readonly names = input.required<string[]>();
  readonly fresh = input.required<string>();
  readonly open = input(false);
  readonly act = output<SessionAct>();

  protected readonly more = signal(false);
  protected readonly title = computed(() => this.said(this.terminal()));

  protected said(name: string): string {
    const { program, rest } = programOf(name);
    return spoken(rest) || program || this.workspaceName();
  }

  protected do(what: SessionAct): void {
    this.more.set(false);
    this.act.emit(what);
  }
}
