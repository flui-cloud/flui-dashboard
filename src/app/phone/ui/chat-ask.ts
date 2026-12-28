import { Component, DestroyRef, computed, effect, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AssistantConfirmCardComponent } from '../../features/components/assistant/assistant-confirm-card.component';
import { FlDialogFocus } from '../../ui/overlays/dialog-focus';
import { FlIcon } from '../../ui/primitives/icon';

/** The answer comes up where the composer was: a tap meant for it must not answer. */
export const ARMED_AFTER_MS = 600;

/** What the assistant wants to do, asked from the bottom of the screen. */
@Component({
  selector: 'app-chat-ask',
  imports: [FlDialogFocus, FlIcon],
  host: { class: 'fa-ask' },
  template: `
    @if (shown()) {
      <div
        class="fa-sheet"
        role="dialog"
        aria-modal="true"
        aria-label="Your answer"
        flDialogFocus
        (dismissed)="shown.set(false)"
        (click)="$event.target === $event.currentTarget && shown.set(false)"
      >
        <section class="fa-sheet__body" tabindex="-1" cdkFocusInitial>
          @if (asks().length > 1) {
            <h2 class="fa-sheet__title" data-testid="ask-count">
              {{ asks().length }} things to approve
            </h2>
          }
          @for (ask of asks(); track ask.id) {
            <div [class.fa-ask__one]="asks().length > 1" data-testid="ask">
              @if (asks().length > 1) {
                <h3 class="fa-ask__title">{{ ask.title }}</h3>
              } @else {
                <h2 class="fa-sheet__title">{{ ask.title }}?</h2>
              }
              @if (ask.priced) {
                <p class="fa-card__text fa-warn" data-testid="ask-price">
                  This has a cost.
                  @if (ask.path; as path) {
                    <button type="button" class="fa-ask__price" (click)="see(path)">
                      See how much
                    </button>
                  }
                </p>
              }
              @if ((details() || !ask.said) && ask.args.length) {
                <dl class="fa-facts" data-testid="ask-facts">
                  @for (entry of ask.args; track entry[0]) {
                    <div>
                      <dt>{{ entry[0] }}</dt>
                      <dd>{{ entry[1] }}</dd>
                    </div>
                  }
                </dl>
              }
              @if (ask.nameToType; as name) {
                <label class="fa-type">
                  <span
                    >Type <b>{{ name }}</b> to confirm</span
                  >
                  <input
                    autocomplete="off"
                    autocapitalize="off"
                    autocorrect="off"
                    spellcheck="false"
                    data-testid="cycle-name"
                    [value]="typed()[ask.id] ?? ''"
                    (input)="type(ask.id, $any($event.target).value)"
                  />
                </label>
              }
            </div>
          }
          <button
            type="button"
            class="fa-btn"
            [class.fa-btn--danger]="isDestructive()"
            [disabled]="!ready() || !armed()"
            (click)="approve()"
            data-testid="approve"
          >
            {{ says() }}
          </button>
          <div style="display: flex">
            <button
              type="button"
              class="fa-btn fa-btn--plain fa-btn--grow"
              [disabled]="!armed()"
              (click)="deny()"
              data-testid="deny"
            >
              Reject
            </button>
            @if (hasDetails()) {
              <button
                type="button"
                class="fa-btn fa-btn--plain fa-btn--link fa-btn--grow"
                [attr.aria-expanded]="details()"
                (click)="details.set(!details())"
                data-testid="details"
              >
                {{ details() ? 'Less' : 'Details' }}
              </button>
            }
          </div>
        </section>
      </div>
    } @else {
      <button type="button" class="fa-ask__pill" (click)="open()" data-testid="ask-again">
        <fl-icon name="lucideHand" [size]="20" />
        Waiting for your answer
      </button>
    }
  `,
})
export class ChatAsk extends AssistantConfirmCardComponent {
  private readonly router = inject(Router);

  protected readonly shown = signal(true);
  protected readonly armed = signal(false);
  protected readonly details = signal(false);

  /** Every action the answer covers, also those the dashboard shows as one. */
  protected readonly asks = computed(() =>
    this.pending().map((action) => {
      const said = action.request?.sentence.trim();
      return {
        id: action.toolCallId,
        said: !!said,
        title: titleOf(said || action.label || this.fallbackLabel(action.name, action.arguments)),
        args: this.argEntries(action.arguments),
        nameToType: action.request?.nameToType,
        priced: !!action.request?.estimateNote,
        path: pathOf(action.request?.decideUrl),
      };
    }),
  );
  protected readonly hasDetails = computed(() => this.asks().some((a) => a.said && a.args.length));
  protected readonly says = computed(() => {
    if (this.asks().length > 1) return `Approve all ${this.asks().length}`;
    return this.isDestructive() ? 'Yes, do it' : 'Approve';
  });

  private arming: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    super();
    effect(() => {
      this.pending();
      this.open();
    });
    inject(DestroyRef).onDestroy(() => clearTimeout(this.arming));
  }

  protected open(): void {
    this.shown.set(true);
    this.armed.set(false);
    clearTimeout(this.arming);
    this.arming = setTimeout(() => this.armed.set(true), ARMED_AFTER_MS);
  }

  protected see(path: string): void {
    void this.router.navigateByUrl(path);
  }

  protected override approve(): void {
    if (this.armed()) super.approve();
  }

  protected override deny(): void {
    if (this.armed()) super.deny();
  }
}

function titleOf(sentence: string): string {
  return `${sentence.charAt(0).toUpperCase()}${sentence.slice(1).replace(/[.?]+$/, '')}`;
}

/** The page is one of this dashboard: only where it leads is taken from the address. */
function pathOf(address: string | undefined): string | null {
  if (!address || !URL.canParse(address, location.origin)) return null;
  const { pathname, search } = new URL(address, location.origin);
  return pathname + search;
}
