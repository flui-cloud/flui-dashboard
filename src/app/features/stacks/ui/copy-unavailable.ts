import { Component, inject, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlEmptyState, FlErrorState, FlLoadingState } from '../../../ui/patterns/states';
import { FlButton } from '../../../ui/primitives/button';
import { CopiedStackStore } from '../data/copied-stack.store';

/** Why a stack cannot be copied right now, or that it is still being read. */
@Component({
  selector: 'app-copy-unavailable',
  imports: [FlButton, FlEmptyState, FlErrorState, FlLoadingState, FlPanel, RouterLink],
  template: `
    <fl-panel>
      @switch (source.state()) {
        @case ('loading') {
          <fl-loading-state [rows]="5" />
        }
        @case ('error') {
          <fl-error-state
            title="Could not load the stack"
            [reason]="source.errorText()"
            (retry)="retry.emit()"
          />
        }
        @case ('missing') {
          <fl-empty-state
            title="Stack not found"
            body="It may have been dissolved, or you may not see it."
          >
            <a flButton routerLink="/apps/applications">Back to applications</a>
          </fl-empty-state>
        }
        @default {
          @if (masked() && source.mayCopy()) {
            <fl-empty-state
              title="Mask mode is on"
              body="Names are hidden, so nothing can be said about the copy. Turn it off to go on."
            />
          } @else {
            <fl-empty-state title="You cannot copy this stack" [body]="reason()">
              <a flButton routerLink="/apps/applications">Back to applications</a>
            </fl-empty-state>
          }
        }
      }
    </fl-panel>
  `,
})
export class CopyUnavailable {
  protected readonly source = inject(CopiedStackStore);
  readonly masked = input(false);
  readonly retry = output<void>();

  protected reason(): string {
    const stack = this.source.stack();
    if (stack?.cloning) return 'It is still being made as a copy itself. Wait until it is done.';
    if (stack && !stack.saved) return 'Group its applications into a stack first.';
    if (stack?.partial) return 'It holds applications you may not see.';
    return 'Ask someone who can create applications in this project.';
  }
}
