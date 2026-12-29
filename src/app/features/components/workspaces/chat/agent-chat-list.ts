import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { WorkspaceChatDto } from '../../../../core/api/model/workspaceChatDto';
import { FlIcon } from '../../../../ui/primitives/icon';
import { formatRelativeTime } from '../../../model/backup-activity';
import { stateOfChat } from '../../../model/agent-chat.models';
import { lastPart } from '../../../model/workspaces.models';
import { WORKSPACE_ICONS } from '../workspace-icons';

/** The clock of its server may be ahead of this one. */
const sayAgo = (at: string): string =>
  formatRelativeTime(new Date(Math.min(Date.parse(at), Date.now() - 1)).toISOString());

/** The conversations of a Workspace, whichever agent they are with. */
@Component({
  selector: 'app-agent-chat-list',
  imports: [RouterLink, FlIcon],
  providers: [WORKSPACE_ICONS],
  template: `
    <ul class="fl-chats">
      @for (chat of chats(); track chat.id) {
        <li>
          <a
            class="fl-chats__one"
            [routerLink]="['/workspaces', workspaceId(), 'chats', chat.id]"
            [attr.aria-current]="chat.id === here() ? 'page' : null"
            data-testid="chat"
          >
            <span
              class="fl-disc fl-disc--{{ state(chat.state, chat.failed).tone }}"
              aria-hidden="true"
            >
              <fl-icon
                [name]="state(chat.state, chat.failed).icon"
                [size]="16"
                [class.is-turning]="chat.state === 'working'"
              />
            </span>
            <span class="min-w-0 flex-1">
              <span class="block truncate font-semibold">{{ chat.title || chat.label }}</span>
              <span class="fl-row-link__note block truncate">{{ note(chat) }}</span>
            </span>
            @if (chat.state === 'asking') {
              <span class="fl-can fl-can--warning">{{ state(chat.state, chat.failed).label }}</span>
            } @else {
              <span class="sr-only">{{ state(chat.state, chat.failed).label }}</span>
            }
          </a>
        </li>
      }
    </ul>
  `,
})
export class AgentChatList {
  readonly workspaceId = input.required<string>();
  readonly chats = input.required<readonly WorkspaceChatDto[]>();
  readonly here = input<string | null>(null);

  protected readonly state = stateOfChat;

  protected note({ label, folder, updatedAt }: WorkspaceChatDto): string {
    const where = folder === '/work' ? '' : ` in ${lastPart(folder)}`;
    return `${label}${where}, ${sayAgo(updatedAt)}`;
  }
}
