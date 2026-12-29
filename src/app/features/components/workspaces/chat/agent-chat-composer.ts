import {
  Component,
  ElementRef,
  computed,
  effect,
  input,
  model,
  output,
  viewChild,
} from '@angular/core';
import { FlIcon } from '../../../../ui/primitives/icon';
import { MESSAGE_MAX } from '../../../model/agent-chat.models';
import { WORKSPACE_ICONS } from '../workspace-icons';

const TALLEST_PX = 180;

@Component({
  selector: 'app-agent-chat-composer',
  imports: [FlIcon],
  providers: [WORKSPACE_ICONS],
  template: `
    @if (tooLong()) {
      <p class="fl-chat__aside" role="alert" data-testid="too-long">
        Too long for one message. Shorten it, or put it in a file.
      </p>
    }
    <form class="fl-chat__composer" (submit)="$event.preventDefault(); send()">
      <textarea
        #field
        rows="1"
        aria-label="Message"
        [placeholder]="hint()"
        [value]="draft()"
        (input)="draft.set(field.value)"
        (keydown.enter)="enter($event)"
        data-testid="message"
      ></textarea>
      @if (busy()) {
        <button
          type="button"
          class="fl-chat__round fl-chat__round--stop"
          aria-label="Stop"
          title="Stop"
          [disabled]="!live()"
          (click)="stopped.emit()"
          data-testid="stop"
        >
          <fl-icon name="lucideSquare" [size]="16" />
        </button>
      }
      @if (!busy() || draft().trim()) {
        <button
          type="submit"
          class="fl-chat__round fl-chat__round--send"
          [attr.aria-label]="busy() ? 'Send when it is done' : 'Send'"
          [title]="busy() ? 'Send when it is done' : 'Send'"
          [disabled]="!live() || !draft().trim() || tooLong()"
          data-testid="send"
        >
          <fl-icon name="lucideArrowUp" [size]="20" />
        </button>
      }
    </form>
  `,
})
export class AgentChatComposer {
  readonly draft = model('');
  readonly hint = input('Message');
  /** It is on something: what is written now waits for its turn. */
  readonly busy = input(false);
  readonly live = input(true);
  readonly sent = output<string>();
  protected readonly tooLong = computed(() => this.draft().trim().length > MESSAGE_MAX);
  readonly stopped = output<void>();

  private readonly field = viewChild.required<ElementRef<HTMLTextAreaElement>>('field');

  constructor() {
    effect(() => {
      const text = this.draft();
      const field = this.field().nativeElement;
      if (field.value !== text) field.value = text;
      field.style.height = 'auto';
      field.style.height = `${Math.min(field.scrollHeight, TALLEST_PX)}px`;
    });
  }

  focus(): void {
    this.field().nativeElement.focus();
  }

  protected send(): void {
    const text = this.draft().trim();
    if (text && this.live() && !this.tooLong()) this.sent.emit(text);
  }

  /** On a phone's own keyboard Enter is a new line of text; the button sends. */
  protected enter(event: Event): void {
    const { shiftKey, isComposing } = event as KeyboardEvent;
    if (shiftKey || isComposing || matchMedia('(pointer: coarse)').matches) return;
    event.preventDefault();
    this.send();
  }
}
