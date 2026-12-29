import {
  Component,
  ElementRef,
  OnDestroy,
  computed,
  effect,
  inject,
  input,
  model,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlSpinner } from '../../../ui/primitives/spinner';
import { AssistantModelSelectionService } from '../../service/assistant-model-selection.service';
import { AssistantChatService, Decision } from '../../service/assistant.service';
import { InferenceSettingsService } from '../../service/inference-settings.service';
import { AssistantClaudeCode } from './assistant-claude-code';
import { AssistantComposerComponent } from './assistant-composer.component';
import { AssistantConfirmCardComponent } from './assistant-confirm-card.component';
import { AssistantConversationList } from './assistant-conversation-list';
import { AssistantEmptyStateComponent } from './assistant-empty-state.component';
import { wireMarkdown } from './assistant-markdown-wiring';
import { AssistantMessageComponent } from './assistant-message.component';
import { AssistantStreamingRow } from './assistant-streaming-row';

/** The conversation itself, the same in the floating panel and on its own page. */
@Component({
  selector: 'app-assistant-thread',
  imports: [
    FlSpinner,
    FlAlert,
    AssistantConfirmCardComponent,
    AssistantMessageComponent,
    AssistantComposerComponent,
    AssistantEmptyStateComponent,
    AssistantConversationList,
    AssistantStreamingRow,
    AssistantClaudeCode,
  ],
  styles: [
    `
      :host ::ng-deep .md-code-block {
        border-color: var(--fl-border);
        border-radius: var(--fl-radius-md);
        font-family: var(--fl-font-mono);
      }
      :host ::ng-deep .md-code-header {
        background: var(--fl-surface-subtle);
        border-bottom-color: var(--fl-border-subtle);
      }
      :host ::ng-deep .md-code-lang,
      :host ::ng-deep .md-copy-btn {
        color: var(--fl-ink-muted);
      }
      :host ::ng-deep .md-copy-btn:hover {
        color: var(--fl-ink);
        background: var(--fl-surface-hover);
      }
      :host ::ng-deep .md-copy-btn.copied {
        color: var(--fl-success);
      }
      :host ::ng-deep .md-code-block pre {
        background: var(--fl-surface-subtle);
      }
      :host ::ng-deep .md-code-block pre code {
        color: var(--fl-ink);
        font-size: 12.5px;
      }
    `,
  ],
  template: `
    <div #scrollEl (scroll)="onScroll()" class="min-h-0 flex-1 overflow-y-auto bg-fl-surface">
      @if (history()) {
        <app-assistant-conversation-list
          [conversations]="chatService.conversations()"
          [activeId]="chatService.activeId()"
          (selected)="selectConv($event)"
          (removed)="deleteConv($event)"
        />
      } @else if (showCenteredComposer()) {
        <div class="flex min-h-full flex-col items-center justify-center gap-4 px-6 py-10">
          <app-assistant-empty-state
            [fullscreen]="true"
            [noInference]="noInference()"
            [hint]="sel.emptyStateHint()"
            [recommended]="sel.recommendedHint()"
            [isAdmin]="isAdmin()"
            [imgOk]="imgOk()"
            (connect)="openConnectionsSettings()"
            (configure)="openProviderSettings()"
            (imgError)="imgOk.set(false)"
          />
          @if (noInference()) {
            <app-assistant-claude-code (navigated)="navigated.emit()" />
          } @else {
            <div class="w-full max-w-2xl">
              <app-assistant-composer
                [fullscreen]="true"
                (sent)="onComposerSent()"
                (navigated)="navigated.emit()"
              />
            </div>
          }
        </div>
      } @else {
        @if (chatService.displayMessages().length === 0) {
          <ng-content />
        }
        <div
          class="flex flex-col gap-4 p-4"
          [class.mx-auto]="full()"
          [class.max-w-3xl]="full()"
          [class.w-full]="full()"
        >
          @if (chatService.loading()) {
            <fl-spinner label="Opening the chat" />
          } @else if (chatService.displayMessages().length === 0) {
            <app-assistant-empty-state
              [noInference]="noInference()"
              [hint]="sel.emptyStateHint()"
              [recommended]="sel.recommendedHint()"
              [isAdmin]="isAdmin()"
              [imgOk]="imgOk()"
              (connect)="openConnectionsSettings()"
              (configure)="openProviderSettings()"
              (imgError)="imgOk.set(false)"
            />
          }

          @for (msg of chatService.displayMessages(); track $index) {
            <app-assistant-message
              [message]="msg"
              [imgOk]="imgOk()"
              (imgError)="imgOk.set(false)"
              (sendMessage)="submitMessage($event)"
              (markdownReady)="onMarkdownReady()"
            />
          }

          @if (
            chatService.streamingText() ||
            chatService.streamingSteps().length ||
            chatService.sending()
          ) {
            <app-assistant-streaming-row
              [text]="chatService.streamingText()"
              [steps]="chatService.streamingSteps()"
            />
          }

          @if (chatService.error()) {
            <fl-alert tone="error" title="The assistant could not answer">
              {{ chatService.error() }}
            </fl-alert>
          }
          @if (mayMoveOn()) {
            <app-assistant-claude-code
              [messages]="chatService.displayMessages()"
              (navigated)="navigated.emit()"
            />
          }
        </div>

        @if (chatService.pendingActions().length > 0) {
          <div class="px-4 pb-4">
            <app-assistant-confirm-card
              [pending]="chatService.pendingActions()"
              (decided)="onConfirmDecision($event)"
            />
          </div>
        }
      }
    </div>

    @if (!history() && !showCenteredComposer()) {
      <div class="shrink-0 border-t border-fl-border bg-fl-surface p-3">
        <app-assistant-composer
          [fullscreen]="full()"
          (sent)="onComposerSent()"
          (navigated)="navigated.emit()"
        />
      </div>
    }
  `,
})
export class AssistantThreadComponent implements OnDestroy {
  protected readonly chatService = inject(AssistantChatService);
  protected readonly sel = inject(AssistantModelSelectionService);
  private readonly inferenceService = inject(InferenceSettingsService);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly scrollEl = viewChild<ElementRef<HTMLElement>>('scrollEl');
  private copyObserver?: MutationObserver;
  private stickToBottom = true;

  /** Drawn wide, with the first message in the middle. */
  readonly full = input(false);
  readonly history = model(false);
  readonly navigated = output<void>();

  protected readonly imgOk = signal(true);
  /** Nothing is being answered or asked: the conversation can go on elsewhere. */
  protected readonly mayMoveOn = computed(() => {
    const chat = this.chatService;
    if (chat.loading() || chat.sending() || chat.pendingActions().length) return false;
    return chat.displayMessages().length > 0 || this.noInference();
  });
  protected readonly noInference = computed(
    () =>
      this.inferenceService.configuredProviders().length === 0 &&
      this.inferenceService.connections().length === 0,
  );
  protected readonly isAdmin = computed(() => this.authService.currentUser()?.isAdmin ?? false);
  protected readonly showCenteredComposer = computed(
    () => this.full() && !this.history() && this.chatService.displayMessages().length === 0,
  );

  constructor() {
    effect(() => {
      this.chatService.streamingText();
      this.chatService.streamingSteps();
      this.scrollToBottom();
    });
    effect(() => {
      const el = this.scrollEl()?.nativeElement;
      if (!el || this.copyObserver) return;
      this.copyObserver = new MutationObserver(() => {
        wireMarkdown(el);
        this.scrollToBottom();
      });
      this.copyObserver.observe(el, { childList: true, subtree: true });
    });
  }

  ngOnDestroy(): void {
    this.copyObserver?.disconnect();
  }

  toEnd(): void {
    this.stickToBottom = true;
    this.scrollToBottom(true);
  }

  protected onScroll(): void {
    const el = this.scrollEl()?.nativeElement;
    if (!el) return;
    this.stickToBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
  }

  protected onMarkdownReady(): void {
    const el = this.scrollEl()?.nativeElement;
    if (el) wireMarkdown(el);
  }

  protected openConnectionsSettings(): void {
    void this.router.navigate(['/settings'], { fragment: 'inference-connections' });
    this.navigated.emit();
  }

  protected openProviderSettings(): void {
    void this.router.navigate(['/management/providers']);
    this.navigated.emit();
  }

  protected selectConv(id: string): void {
    this.chatService.switchTo(id);
    this.history.set(false);
  }

  protected deleteConv(id: string): void {
    const wasActive = id === this.chatService.activeId();
    this.chatService.deleteConversation(id);
    if (wasActive) this.history.set(false);
  }

  protected onConfirmDecision(decision: Decision): void {
    this.stickToBottom = true;
    this.chatService.approvePending(decision);
  }

  protected onComposerSent(): void {
    this.toEnd();
  }

  protected submitMessage(content: string): void {
    this.stickToBottom = true;
    this.chatService.send(content, this.sel.selectedOpts() ?? undefined);
  }

  private scrollToBottom(force = false): void {
    const el = this.scrollEl()?.nativeElement;
    if (!el || this.history()) return;
    if (!force && !this.stickToBottom) return;
    el.scrollTop = el.scrollHeight;
  }
}
