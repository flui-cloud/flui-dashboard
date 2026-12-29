import {
  Component,
  DestroyRef,
  ElementRef,
  afterRenderEffect,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { FlIcon } from '../../../../ui/primitives/icon';
import { Ask, ChatView, blocksOf, lastSaid, sayAnswer } from '../../../model/agent-chat.models';
import { wireMarkdown } from '../../assistant/assistant-markdown-wiring';
import { WORKSPACE_ICONS } from '../workspace-icons';
import { AgentChatSteps } from './agent-chat-steps';
import { AgentText } from './agent-text';

const FOLLOWED_PX = 60;

/** What was said and done, down to now. */
@Component({
  selector: 'app-agent-chat-thread',
  imports: [FlIcon, AgentChatSteps, AgentText],
  providers: [WORKSPACE_ICONS],
  host: { class: 'fl-chat__middle' },
  template: `
    <div #scroller class="fl-chat__scroll" (scroll)="scrolled()" tabindex="-1">
      <div #thread class="fl-chat__thread" role="log" aria-label="Conversation">
        @if (view().cut) {
          <p class="fl-chat__aside">The beginning is no longer kept</p>
        }
        @for (block of blocks(); track block.kind + block.id) {
          @switch (block.kind) {
            @case ('you') {
              <div class="fl-chat__you" [class.is-waiting]="block.at !== 'sent'" data-testid="you">
                <span class="sr-only">You</span>
                <p>{{ block.text }}</p>
              </div>
              @if (block.at === 'waits') {
                <span class="fl-chat__under" data-testid="waits"
                  ><fl-icon name="lucideClock" [size]="14" />Next in line</span
                >
              } @else if (block.at === 'unsent') {
                <button
                  type="button"
                  class="fl-chat__under fl-chat__under--act"
                  (click)="back.emit({ id: block.id, text: block.text })"
                  data-testid="unsent"
                >
                  <fl-icon name="lucideRotateCcw" [size]="14" />Not sent. Write it again
                </button>
              }
            }
            @case ('text') {
              <app-agent-text [text]="block.text" data-testid="text" />
            }
            @case ('steps') {
              <app-agent-chat-steps [steps]="block.steps" />
            }
            @case ('ask') {
              <p class="fl-chat__aside" data-testid="answered">
                <fl-icon [name]="refused(block) ? 'lucideX' : 'lucideCheck'" [size]="16" />
                <span class="min-w-0"
                  ><b>{{ said(block) }}</b> {{ asked(block) }}</span
                >
              </p>
            }
            @case ('stopped') {
              <p class="fl-chat__aside"><fl-icon name="lucideSquare" [size]="14" />Stopped</p>
            }
            @case ('note') {
              <div
                class="fl-chat__note"
                [class.is-bad]="block.code === 'error' || block.code === 'broken'"
                [attr.data-testid]="'note-' + (block.code ?? 'plain')"
              >
                <p>{{ block.text }}</p>
                @if (block.id === lastNote()) {
                  <div class="fl-chat__acts">
                    @if (block.code === 'sign-in' || block.code === 'plan') {
                      <button
                        type="button"
                        class="fl-chat__act fl-chat__act--main"
                        (click)="terminal.emit(block.code)"
                        data-testid="to-terminal"
                      >
                        <fl-icon
                          [name]="block.code === 'plan' ? 'lucideSquareTerminal' : 'lucideKeyRound'"
                          [size]="18"
                        />{{ block.code === 'plan' ? 'Go on in the terminal' : 'Sign in' }}
                      </button>
                    }
                    @if (block.code && lastSaid(); as text) {
                      <button
                        type="button"
                        class="fl-chat__act"
                        [disabled]="!live()"
                        (click)="again.emit(text)"
                        data-testid="again"
                      >
                        <fl-icon name="lucideRotateCcw" [size]="18" />Try again
                      </button>
                    }
                  </div>
                }
              </div>
            }
          }
        }
        @if (thinking()) {
          <p class="fl-chat__aside" data-testid="thinking">
            <fl-icon class="is-turning" name="lucideLoaderCircle" [size]="16" />Working
          </p>
        }
      </div>
    </div>
    @if (away()) {
      <button
        type="button"
        class="fl-chat__down"
        aria-label="To the last message"
        (click)="toEnd()"
        data-testid="down"
      >
        <fl-icon name="lucideArrowDown" [size]="20" />
      </button>
    }
  `,
})
export class AgentChatThread {
  readonly view = input.required<ChatView>();
  readonly live = input(true);
  readonly terminal = output<'sign-in' | 'plan'>();
  readonly again = output<string>();
  readonly back = output<{ id: string; text: string }>();

  private readonly scroller = viewChild.required<ElementRef<HTMLElement>>('scroller');
  private readonly thread = viewChild.required<ElementRef<HTMLElement>>('thread');
  protected readonly away = signal(false);

  protected readonly blocks = computed(() => blocksOf(this.view().items));
  protected readonly said = sayAnswer;
  /** What can be done about something is offered only while nothing came after it. */
  protected readonly lastNote = computed(() => {
    const last = this.view().items.at(-1);
    return last?.kind === 'note' && this.view().state !== 'working' ? last.id : null;
  });
  protected readonly lastSaid = computed(() => lastSaid(this.view().items));
  protected readonly thinking = computed(() => {
    const { items, state } = this.view();
    const last = items.at(-1);
    if (last?.kind === 'you' && last.at === 'sending') return true;
    return (
      state === 'working' &&
      !items.some(
        (i) => (i.kind === 'text' && i.growing) || (i.kind === 'step' && i.state === 'running'),
      )
    );
  });

  constructor() {
    afterRenderEffect(() => {
      this.view();
      wireMarkdown(this.thread().nativeElement);
      if (!this.away()) this.toEnd();
    });
    // The place gets smaller when a question or the keyboard comes up.
    const resized = new ResizeObserver(() => {
      if (!this.away()) this.toEnd();
    });
    afterRenderEffect(() => {
      resized.observe(this.scroller().nativeElement);
      resized.observe(this.thread().nativeElement);
    });
    inject(DestroyRef).onDestroy(() => resized.disconnect());
  }

  toEnd(): void {
    const place = this.scroller().nativeElement;
    place.scrollTop = place.scrollHeight;
  }

  protected scrolled(): void {
    const { scrollHeight, scrollTop, clientHeight } = this.scroller().nativeElement;
    this.away.set(scrollHeight - scrollTop - clientHeight > FOLLOWED_PX);
  }

  protected refused(ask: Ask): boolean {
    if (!ask.answered) return true;
    return ask.choices.find((c) => c.id === ask.answered!.choice)?.kind === 'deny';
  }

  protected asked(ask: Ask): string {
    return ask.questions.length ? ask.questions.map((q) => q.text).join(' ') : ask.title;
  }
}
