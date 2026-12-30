import { Component, inject, input, output } from '@angular/core';
import { provideIcons } from '@ng-icons/core';
import { lucideSquareTerminal } from '@ng-icons/lucide';
import { FlButton } from '../../../ui/primitives/button';
import { FlIcon } from '../../../ui/primitives/icon';
import { handoffOfChat } from '../../model/chat-handoff.models';
import { ClaudeCodeService } from '../../service/claude-code.service';

/** Takes the conversation to Claude Code, for whoever has a subscription of their own. */
@Component({
  selector: 'app-assistant-claude-code',
  imports: [FlButton, FlIcon],
  providers: [provideIcons({ lucideSquareTerminal })],
  host: { class: 'contents' },
  template: `
    @if (claude.offered()) {
      <button
        flButton
        class="fl-btn--touch self-start"
        type="button"
        (click)="go()"
        data-testid="claude-code"
      >
        <fl-icon name="lucideSquareTerminal" [size]="18" />{{
          messages().length ? 'Continue in Claude Code' : 'Work in Claude Code'
        }}
      </button>
    }
  `,
})
export class AssistantClaudeCode {
  protected readonly claude = inject(ClaudeCodeService);
  readonly messages = input<readonly { role: string; content?: string | null }[]>([]);
  readonly navigated = output<void>();

  constructor() {
    void this.claude.look();
  }

  protected async go(): Promise<void> {
    if (await this.claude.go(handoffOfChat(this.messages()))) this.navigated.emit();
  }
}
