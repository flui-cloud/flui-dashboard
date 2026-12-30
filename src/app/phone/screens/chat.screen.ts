import {
  Component,
  ElementRef,
  OnDestroy,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { SandboxService } from '../../core/services/sandbox.service';
import { AssistantClaudeCode } from '../../features/components/assistant/assistant-claude-code';
import { AssistantMessageComponent } from '../../features/components/assistant/assistant-message.component';
import { AssistantStreamingRow } from '../../features/components/assistant/assistant-streaming-row';
import { wireMarkdown } from '../../features/components/assistant/assistant-markdown-wiring';
import { AssistantModelPickerComponent } from '../../features/components/assistant/assistant-model-picker.component';
import { AssistantModelSelectionService } from '../../features/service/assistant-model-selection.service';
import { AssistantChatService, Decision } from '../../features/service/assistant.service';
import { ConfirmService } from '../../ui/overlays/confirm';
import { FlIcon } from '../../ui/primitives/icon';
import { ChatStarter } from '../../features/service/chat-starter';
import { NowStore } from '../model/now.store';
import { sayDay } from '../model/words';
import { PhoneMe } from '../ui/bar';
import { ChatAsk } from '../ui/chat-ask';
import { PHONE_ICONS } from '../ui/icons';
import { PhoneWaiting } from '../ui/waiting';

const FOLLOWED_PX = 60;

/** How things are, in one sentence, and the chat that starts from it. */
@Component({
  selector: 'app-chat-screen',
  imports: [
    PhoneWaiting,
    RouterLink,
    FlIcon,
    AssistantClaudeCode,
    AssistantMessageComponent,
    AssistantModelPickerComponent,
    AssistantStreamingRow,
    ChatAsk,
    PhoneMe,
  ],
  providers: [PHONE_ICONS],
  host: { class: 'fa-screen' },
  template: `
    <header class="fa-bar">
      @if (history()) {
        <button type="button" class="fa-round" aria-label="Back" (click)="history.set(false)">
          <fl-icon name="lucideChevronLeft" [size]="24" />
        </button>
        <h1 class="fa-bar__title">Conversations</h1>
      } @else if (talking()) {
        <button
          type="button"
          class="fa-round"
          aria-label="Back"
          (click)="chat.newConversation()"
          data-testid="leave"
        >
          <fl-icon name="lucideChevronLeft" [size]="24" />
        </button>
        <h1 class="fa-bar__title">{{ title() }}</h1>
      } @else {
        <button
          type="button"
          class="fa-round"
          aria-label="Conversations"
          (click)="history.set(true)"
          data-testid="conversations"
        >
          <fl-icon name="lucideHistory" [size]="24" />
        </button>
        @if (now.projects().length > 1) {
          <label class="fa-pick" style="margin: 0 auto">
            <span>{{ now.projectName() }}</span>
            <fl-icon name="lucideChevronDown" [size]="18" />
            <select
              aria-label="Project"
              (change)="now.project.set($any($event.target).value || null)"
              data-testid="project"
            >
              <option value="" [selected]="!now.project()">All projects</option>
              @for (project of now.projects(); track project.id) {
                <option [value]="project.id" [selected]="project.id === now.project()">
                  {{ project.name }}
                </option>
              }
            </select>
          </label>
        } @else {
          <h1 class="fa-bar__title">Flui</h1>
        }
      }
      @if (talking() || history()) {
        <button
          type="button"
          class="fa-round"
          aria-label="New conversation"
          (click)="chat.newConversation(); history.set(false)"
          data-testid="new-chat"
        >
          <fl-icon name="lucidePlus" [size]="24" />
        </button>
      } @else {
        <app-me />
      }
    </header>

    @if (history()) {
      <div class="fa-body fa-body--list">
        @if (kept().length) {
          <ul class="fa-list">
            @for (one of kept(); track one.id) {
              <li style="display: flex; align-items: center">
                <button
                  type="button"
                  class="fa-line fa-line--tall"
                  style="min-width: 0"
                  (click)="open(one.id)"
                  data-testid="conversation"
                >
                  <span class="fa-line__text">
                    <span class="fa-line__name">{{ one.title }}</span>
                    @if (one.lastUsedAt) {
                      <span class="fa-line__note">{{ day(one.lastUsedAt) }}</span>
                    }
                  </span>
                  @if (one.waiting) {
                    <span class="fa-line__value fa-line__value--strong fa-accent">Your turn</span>
                  }
                </button>
                <button
                  type="button"
                  class="fa-round fa-muted"
                  [attr.aria-label]="'Delete ' + one.title"
                  (click)="remove(one)"
                >
                  <fl-icon name="lucideTrash2" [size]="20" />
                </button>
              </li>
            }
          </ul>
        } @else {
          <div class="fa-empty">
            <span class="fa-disc fa-disc--large fa-disc--soft"
              ><fl-icon name="lucideMessageCircle" [size]="32"
            /></span>
            <h2 class="fa-empty__title">No conversations yet</h2>
          </div>
        }
      </div>
    } @else if (talking()) {
      <div #scroller class="fa-body fa-chat" (scroll)="scrolled()">
        @if (chat.loading()) {
          <app-waiting like="talk" />
        }
        @for (message of chat.displayMessages(); track $index) {
          <app-assistant-message
            [message]="message"
            (sendMessage)="say($event)"
            (markdownReady)="wire()"
          />
        }
        @if (chat.streamingText() || chat.streamingSteps().length || chat.sending()) {
          <app-assistant-streaming-row
            [text]="chat.streamingText()"
            [steps]="chat.streamingSteps()"
          />
        }
        @if (chat.error(); as said) {
          <p class="fa-note" role="alert">{{ said }}</p>
          @if (about(); as t) {
            <a
              class="fa-btn fa-btn--soft"
              style="align-self: flex-start"
              [routerLink]="t.link"
              data-testid="instead"
              >{{ t.act }}</a
            >
          }
        }
        @if (!chat.loading() && !chat.sending() && !chat.pendingActions().length) {
          <app-assistant-claude-code [messages]="chat.displayMessages()" />
        }
      </div>
    } @else {
      <div class="fa-body fa-home">
        @if (now.unread()) {
          <fl-icon class="fa-muted" name="lucideCloudOff" [size]="32" />
          <h1 class="fa-title">Flui did not answer.</h1>
          <button type="button" class="fa-btn" (click)="now.load()">Try again</button>
        } @else if (!now.sure()) {
          <app-waiting like="headline" />
        } @else if (!now.apps().length && !trouble()) {
          <img src="icons/flui-mark.svg" alt="" width="60" height="60" />
          <h1 class="fa-title" data-testid="headline">Nothing runs here yet.</h1>
          <a class="fa-btn" routerLink="/apps/deploy/new">Deploy an app</a>
        } @else {
          <img src="icons/flui-mark.svg" alt="" width="60" height="60" />
          <h1 class="fa-title" data-testid="headline">
            {{ now.headline().first }} <span class="fa-muted">{{ now.headline().rest }}</span>
          </h1>
          @if (trouble(); as t) {
            <div class="fa-home__acts">
              <a class="fa-btn" [routerLink]="t.link" data-testid="look">{{ t.act }}</a>
              @if (models.ready()) {
                <button
                  type="button"
                  class="fa-btn fa-btn--soft"
                  (click)="say(t.question)"
                  data-testid="what"
                >
                  Ask Flui
                </button>
              }
            </div>
          }
        }
      </div>
      @if (models.ready() && !now.unread()) {
        <div class="fa-chips">
          @for (idea of ideas; track idea) {
            <button type="button" class="fa-chip" (click)="say(idea)">{{ idea }}</button>
          }
          <a class="fa-chip" routerLink="/apps/deploy/new">Deploy an app</a>
        </div>
      }
    }

    @if (talking() && !history() && chat.pendingActions().length) {
      <app-chat-ask [pending]="chat.pendingActions()" (decided)="decide($event)" />
    }
    @if (!history()) {
      @if (models.ready()) {
        @if (talking() && choices.pickerOptions().length > 2) {
          <div class="fa-model"><app-assistant-model-picker /></div>
        }
        <form class="fa-composer" (submit)="$event.preventDefault(); send(field)">
          <textarea
            #field
            rows="1"
            aria-label="Message"
            [placeholder]="talking() ? 'Reply' : 'Ask Flui'"
            [value]="draft()"
            (input)="draft.set(field.value); grow(field)"
            (keydown.enter)="enter($event, field)"
            data-testid="message"
          ></textarea>
          <button
            type="submit"
            class="fa-round fa-composer__send"
            aria-label="Send"
            [disabled]="chat.sending() || !draft().trim()"
            data-testid="send"
          >
            <fl-icon name="lucideArrowUp" [size]="20" />
          </button>
        </form>
      } @else if (models.known() && !sandbox.visitor()) {
        <section class="fa-connect" data-testid="connect">
          <p>Connect a model to chat with Flui</p>
          <a class="fa-btn fa-btn--small" routerLink="/settings" fragment="inference-connections"
            >Connect</a
          >
          <app-assistant-claude-code />
        </section>
      }
    }
  `,
})
export class ChatScreen implements OnDestroy {
  protected readonly chat = inject(AssistantChatService);
  protected readonly choices = inject(AssistantModelSelectionService);
  protected readonly models = inject(ChatStarter);
  protected readonly now = inject(NowStore);
  protected readonly sandbox = inject(SandboxService);
  private readonly confirmer = inject(ConfirmService);
  private readonly router = inject(Router);
  private readonly scroller = viewChild<ElementRef<HTMLElement>>('scroller');

  protected readonly history = signal(false);
  protected readonly draft = signal('');
  protected readonly day = sayDay;
  protected readonly ideas = ['What changed today?', 'What uses the most memory?'];

  protected readonly talking = computed(
    () =>
      this.chat.loading() ||
      this.chat.sending() ||
      this.chat.displayMessages().length > 0 ||
      !!this.chat.error(),
  );
  protected readonly trouble = computed(() => this.now.troubles()[0] ?? null);
  /** What the last question was about, for when no model answers it. */
  protected readonly about = computed(() => {
    const said = this.chat
      .messages()
      .filter((m) => m.role === 'user')
      .at(-1)?.content;
    return this.now.troubles().find((t) => t.question === said) ?? null;
  });
  protected readonly kept = computed(() =>
    this.chat.conversations().filter((c) => c.lastUsedAt || c.messages.length || c.waiting),
  );
  protected readonly title = computed(
    () =>
      this.chat.conversations().find((c) => c.id === this.chat.activeId())?.title ||
      'New conversation',
  );

  private atEnd = true;
  private watcher?: MutationObserver;
  /** The place gets smaller when a question or the keyboard comes up. */
  private readonly resized = new ResizeObserver(() => this.toEnd());

  constructor() {
    this.now.follow();
    void this.models.look();
    effect(() => {
      this.chat.streamingText();
      this.chat.streamingSteps();
      this.chat.displayMessages();
      this.toEnd();
    });
    effect(() => {
      const place = this.scroller()?.nativeElement;
      this.watcher?.disconnect();
      this.resized.disconnect();
      if (!place) return;
      this.resized.observe(place);
      this.atEnd = true;
      this.watcher = new MutationObserver(() => {
        wireMarkdown(place);
        this.toEnd();
      });
      this.watcher.observe(place, { childList: true, subtree: true });
    });
  }

  ngOnDestroy(): void {
    this.watcher?.disconnect();
    this.resized.disconnect();
  }

  protected say(text: string): void {
    if (this.chat.sending()) return;
    this.atEnd = true;
    this.chat.send(text, this.choices.selectedOpts() ?? undefined);
  }

  protected send(field: HTMLTextAreaElement): void {
    const text = this.draft().trim();
    if (!text || this.chat.sending()) return;
    this.say(text);
    this.draft.set('');
    field.value = '';
    this.grow(field);
  }

  /** On a phone's own keyboard Enter is a new line of text; the button sends. */
  protected enter(event: Event, field: HTMLTextAreaElement): void {
    if ((event as KeyboardEvent).shiftKey || matchMedia('(pointer: coarse)').matches) return;
    event.preventDefault();
    this.send(field);
  }

  protected grow(field: HTMLTextAreaElement): void {
    field.style.height = 'auto';
    field.style.height = `${Math.min(field.scrollHeight, 140)}px`;
  }

  protected decide(decision: Decision): void {
    this.atEnd = true;
    this.chat.approvePending(decision);
  }

  protected open(id: string): void {
    this.chat.switchTo(id);
    this.history.set(false);
  }

  protected async remove(one: { id: string; title: string }): Promise<void> {
    const sure = await this.confirmer.confirm({
      title: 'Delete this conversation?',
      body: one.title,
      confirmLabel: 'Delete',
      destructive: true,
    });
    if (sure) this.chat.deleteConversation(one.id);
  }

  protected wire(): void {
    const place = this.scroller()?.nativeElement;
    if (place) wireMarkdown(place);
  }

  protected scrolled(): void {
    const place = this.scroller()?.nativeElement;
    if (place) {
      this.atEnd = place.scrollHeight - place.scrollTop - place.clientHeight < FOLLOWED_PX;
    }
  }

  private toEnd(): void {
    const place = this.scroller()?.nativeElement;
    if (place && this.atEnd) setTimeout(() => (place.scrollTop = place.scrollHeight));
  }
}
