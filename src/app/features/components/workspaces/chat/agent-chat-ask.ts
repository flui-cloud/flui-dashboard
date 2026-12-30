import {
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { FlIcon } from '../../../../ui/primitives/icon';
import { Answers, Ask, Choice, Question } from '../../../model/agent-chat.models';
import { WORKSPACE_ICONS } from '../workspace-icons';
import { STEP_ICONS } from './agent-chat-steps';

/** It comes up under a finger that meant something else: that tap must not answer. */
export const ARMED_AFTER_MS = 600;

/** What the agent waits for: a permission, or answers to its questions. */
@Component({
  selector: 'app-agent-chat-ask',
  imports: [FlIcon],
  providers: [WORKSPACE_ICONS],
  host: { class: 'fl-chat__ask', role: 'group', 'aria-label': 'Waiting for your answer' },
  template: `
    @if (ask().questions.length) {
      <div class="fl-chat__ask-body">
        @for (question of ask().questions; track question.id) {
          <fieldset class="fl-chat__question" data-testid="question">
            <legend>{{ question.text }}</legend>
            @for (option of question.options; track option.label) {
              <button
                type="button"
                class="fl-chat__option"
                [attr.role]="question.many ? 'checkbox' : 'radio'"
                [attr.aria-checked]="isPicked(question, option.label)"
                (click)="pick(question, option.label)"
                data-testid="option"
              >
                <span class="fl-chat__option-text">
                  <span>{{ option.label }}</span>
                  @if (option.about) {
                    <span class="fl-chat__soft">{{ option.about }}</span>
                  }
                </span>
                @if (isPicked(question, option.label)) {
                  <fl-icon name="lucideCheck" [size]="18" />
                }
              </button>
            }
            @if (question.other || !question.options.length) {
              <input
                #own
                class="fl-chat__own"
                type="text"
                [attr.aria-label]="question.options.length ? 'Something else' : question.text"
                [placeholder]="question.options.length ? 'Something else' : 'Your answer'"
                [value]="words()[question.id] ?? ''"
                (input)="write(question, own.value)"
                data-testid="own"
              />
            }
          </fieldset>
        }
      </div>
      <div class="fl-chat__acts">
        <button
          type="button"
          class="fl-chat__act fl-chat__act--main"
          [disabled]="!complete() || !ready()"
          (click)="reply()"
          data-testid="reply"
        >
          Answer
        </button>
        <button
          type="button"
          class="fl-chat__act"
          [disabled]="!ready()"
          (click)="answered.emit({})"
          data-testid="skip"
        >
          Skip
        </button>
      </div>
    } @else {
      <div class="fl-chat__ask-body">
        <p class="fl-chat__ask-title">
          <fl-icon [name]="icons[ask().what]" [size]="20" />{{ ask().title }}
        </p>
        @if (ask().detail; as detail) {
          @if (detail !== ask().title) {
            <pre data-testid="ask-detail">{{ detail }}</pre>
          }
        }
      </div>
      @if (ask().left) {
        <p class="fl-chat__aside" role="alert" data-testid="ask-left">
          Too long to show whole: {{ ask().left }} characters in the middle are left out.
        </p>
      }
      <div class="fl-chat__acts">
        @for (choice of choices(); track choice.id) {
          <button
            type="button"
            class="fl-chat__act"
            [class.fl-chat__act--main]="choice.kind === 'allow'"
            [disabled]="!ready()"
            (click)="answered.emit({ choice: choice.id })"
            [attr.data-testid]="'choice-' + choice.kind"
          >
            {{ choice.label }}
          </button>
        }
      </div>
    }
  `,
})
export class AgentChatAsk {
  readonly ask = input.required<Ask>();
  readonly live = input(true);
  readonly answered = output<{ choice?: string; answers?: Answers }>();

  protected readonly icons = STEP_ICONS;
  private readonly armed = signal(false);
  private readonly picked = signal<Answers>({});
  protected readonly words = signal<Readonly<Record<string, string>>>({});
  protected readonly ready = computed(() => this.armed() && this.live());
  /** Yes first, then for good, then no: whatever order each agent has them in. */
  protected readonly choices = computed(() => {
    const order: Choice['kind'][] = ['allow', 'always', 'deny'];
    return [...this.ask().choices].sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
  });
  private readonly answers = computed(() =>
    Object.fromEntries(
      this.ask().questions.map(({ id }): [string, string[]] => {
        const own = this.words()[id]?.trim();
        return [id, [...(this.picked()[id] ?? []), ...(own ? [own] : [])]];
      }),
    ),
  );
  protected readonly complete = computed(() =>
    Object.values(this.answers()).every((answer) => answer.length > 0),
  );

  constructor() {
    let arming: ReturnType<typeof setTimeout> | undefined;
    const id = computed(() => this.ask().id);
    effect(() => {
      id();
      clearTimeout(arming);
      this.armed.set(false);
      this.picked.set({});
      this.words.set({});
      arming = setTimeout(() => this.armed.set(true), ARMED_AFTER_MS);
    });
    inject(DestroyRef).onDestroy(() => clearTimeout(arming));
  }

  protected isPicked({ id }: Question, label: string): boolean {
    return !!this.picked()[id]?.includes(label);
  }

  protected pick({ id, many }: Question, label: string): void {
    this.picked.update((now) => {
      const before = now[id] ?? [];
      if (before.includes(label)) return { ...now, [id]: before.filter((one) => one !== label) };
      return { ...now, [id]: many ? [...before, label] : [label] };
    });
    if (!many) this.words.update((now) => ({ ...now, [id]: '' }));
  }

  protected write({ id, many }: Question, text: string): void {
    this.words.update((now) => ({ ...now, [id]: text }));
    if (!many && text.trim()) this.picked.update((now) => ({ ...now, [id]: [] }));
  }

  protected reply(): void {
    if (this.complete() && this.ready()) this.answered.emit({ answers: this.answers() });
  }
}
