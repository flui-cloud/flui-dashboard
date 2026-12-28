import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { provideIcons } from '@ng-icons/core';
import {
  lucideChevronLeft,
  lucideChevronRight,
  lucideHistory,
  lucideSquarePen,
} from '@ng-icons/lucide';
import { whenBack } from '../../../core/state/when-back';
import { InboxStore } from '../../../core/services/inbox.store';
import { SandboxService } from '../../../core/services/sandbox.service';
import { FlButton } from '../../../ui/primitives/button';
import { FlIcon } from '../../../ui/primitives/icon';
import { FlStatus } from '../../../ui/primitives/status';
import { AssistantModelSelectionService } from '../../service/assistant-model-selection.service';
import { AssistantChatService } from '../../service/assistant.service';
import { FleetService } from '../../service/fleet.service';
import { InferenceSettingsService } from '../../service/inference-settings.service';
import { AssistantModelPickerComponent } from './assistant-model-picker.component';
import { AssistantThreadComponent } from './assistant-thread.component';

/** The assistant as a page of its own, opened by what needs the person now. */
@Component({
  selector: 'app-assistant-page',
  imports: [
    RouterLink,
    FlButton,
    FlIcon,
    FlStatus,
    AssistantModelPickerComponent,
    AssistantThreadComponent,
  ],
  providers: [
    provideIcons({ lucideChevronLeft, lucideChevronRight, lucideHistory, lucideSquarePen }),
  ],
  host: { class: 'flex min-h-0 flex-1 flex-col' },
  template: `
    <section class="fl-panel mx-auto flex min-h-0 w-full max-w-3xl flex-1 flex-col overflow-hidden">
      <header class="fl-panel__header">
        @if (history()) {
          <button
            flButton="ghost"
            [iconOnly]="true"
            type="button"
            aria-label="Back to the conversation"
            (click)="history.set(false)"
          >
            <fl-icon name="lucideChevronLeft" />
          </button>
          <h1 class="fl-panel__title flex-1 truncate">Conversations</h1>
        } @else {
          <h1 class="fl-panel__title flex-1 truncate">Assistant</h1>
          <div class="fl-panel__actions">
            @if (sel.pickerOptions().length > 1) {
              <app-assistant-model-picker placement="below" />
            }
            @if (chat.conversations().length > 1) {
              <button flButton="ghost" type="button" (click)="history.set(true)">
                <fl-icon name="lucideHistory" />
                History
              </button>
            }
            @if (chat.displayMessages().length > 0) {
              <button
                flButton="ghost"
                [iconOnly]="true"
                type="button"
                aria-label="New conversation"
                (click)="chat.newConversation()"
              >
                <fl-icon name="lucideSquarePen" />
              </button>
            }
          </div>
        }
      </header>
      <app-assistant-thread class="flex min-h-0 flex-1 flex-col" [(history)]="history">
        @if (now().length) {
          <ul class="fl-rows border-b border-fl-border-subtle" data-testid="assistant-now">
            @for (row of now(); track row.link) {
              <li>
                <a class="fl-row-link" [routerLink]="row.link">
                  <span class="fl-row-link__text">
                    <fl-status tone="warning" [label]="row.title" />
                    @if (row.note) {
                      <span class="fl-row-link__note block truncate">{{ row.note }}</span>
                    }
                  </span>
                  <fl-icon name="lucideChevronRight" [size]="16" />
                </a>
              </li>
            }
          </ul>
        }
      </app-assistant-thread>
    </section>
  `,
})
export class AssistantPageComponent implements OnInit {
  protected readonly chat = inject(AssistantChatService);
  protected readonly sel = inject(AssistantModelSelectionService);
  private readonly inference = inject(InferenceSettingsService);
  private readonly inbox = inject(InboxStore);
  private readonly fleet = inject(FleetService);
  private readonly sandbox = inject(SandboxService);
  protected readonly history = signal(false);

  protected readonly now = computed(() => {
    const waiting = this.inbox.waiting();
    const issues = this.fleet.needsYou();
    return [
      ...(waiting
        ? [
            {
              title: waiting === 1 ? '1 request waits for you' : `${waiting} requests wait for you`,
              note: this.inbox.latest().find((i) => i.state === 'waiting')?.title,
              link: '/inbox/waiting',
            },
          ]
        : []),
      ...(issues?.count
        ? [
            {
              title: issues.count === 1 ? '1 open issue' : `${issues.count} open issues`,
              note: issues.items[0]?.title,
              link: '/dashboard',
            },
          ]
        : []),
    ];
  });

  constructor() {
    whenBack(() => this.readIssues());
  }

  ngOnInit(): void {
    void this.inference.loadProviders();
    void this.inference.loadConnections();
    void this.inference.loadRecommendations();
    void this.readIssues();
  }

  private async readIssues(): Promise<void> {
    if (!this.sandbox.guest()) await this.fleet.loadNeedsYou();
  }
}
