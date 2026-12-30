import { Component, computed, inject, input, output, signal } from '@angular/core';
import { Router } from '@angular/router';
import { questionAbout } from '../../features/components/logs/log-lines.component';
import {
  LEVEL_WORD,
  LogLine,
  logText,
  sayMoment,
  sourceKey,
} from '../../features/model/log.models';
import { ChatStarter } from '../../features/service/chat-starter';
import { LogBook } from '../../features/service/log-book';
import { ToastService } from '../../shared/services/toast.service';
import { FlIcon } from '../../ui/primitives/icon';
import { PHONE_ICONS } from './icons';
import { PhoneSheet } from './sheet';

/** One line, whole, and what can be done from it. */
@Component({
  selector: 'app-log-line',
  imports: [FlIcon, PhoneSheet],
  providers: [PHONE_ICONS],
  template: `
    <app-sheet [title]="line().source.name" (closed)="closed.emit()">
      <p class="fa-logline__when">
        <span
          [class.fa-bad]="line().level === 'error'"
          [class.fa-warn]="line().level === 'warning'"
          >{{ word() }}</span
        >
        · {{ when() }}
      </p>
      <pre class="fa-logline__text" tabindex="0" role="region" aria-label="The whole line">{{
        line().text
      }}</pre>
      @if (facts().length) {
        <dl class="fa-facts">
          @for (fact of facts(); track fact[0]) {
            <div>
              <dt>{{ fact[0] }}</dt>
              <dd>{{ fact[1] }}</dd>
            </div>
          }
        </dl>
      }
      <ul class="fa-list">
        <li>
          <button type="button" class="fa-line" (click)="around()" data-testid="around">
            <fl-icon name="lucideClock" [size]="20" />
            <span class="fa-line__text">Around this moment</span>
          </button>
        </li>
        @if (many()) {
          <li>
            <button type="button" class="fa-line" (click)="only()" data-testid="only">
              <fl-icon name="lucideListFilter" [size]="20" />
              <span class="fa-line__text">Only {{ line().source.name }}</span>
            </button>
          </li>
        }
        <li>
          <button type="button" class="fa-line" (click)="copy()" data-testid="copy">
            <fl-icon [name]="copied() ? 'lucideCheck' : 'lucideCopy'" [size]="20" />
            <span class="fa-line__text">{{ copied() ? 'Copied' : 'Copy the line' }}</span>
          </button>
        </li>
        @if (chat.ready()) {
          <li>
            <button type="button" class="fa-line" (click)="ask()" data-testid="ask">
              <fl-icon name="lucideSparkles" [size]="20" />
              <span class="fa-line__text">Ask Flui</span>
            </button>
          </li>
        }
      </ul>
    </app-sheet>
  `,
})
export class PhoneLogLine {
  private readonly book = inject(LogBook);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  protected readonly chat = inject(ChatStarter);

  readonly line = input.required<LogLine>();
  /** Among the lines of others, so that it can be read alone. */
  readonly many = input(true);
  readonly closed = output<void>();

  protected readonly copied = signal(false);
  protected readonly word = computed(() => LEVEL_WORD[this.line().level]);
  protected readonly when = computed(() => {
    const { at, times, firstAt } = this.line();
    return times > 1 ? `${times} times, ${sayMoment(firstAt)} to ${sayMoment(at)}` : sayMoment(at);
  });
  protected readonly facts = computed(() => {
    const { source, part, fields } = this.line();
    const who = source.kind === 'application' ? 'Copy' : 'Written by';
    return [...(part ? [[who, part]] : []), ...Object.entries(fields ?? {})];
  });

  protected around(): void {
    this.book.aroundMoment(this.line().at);
    this.closed.emit();
  }

  protected only(): void {
    this.book.only(sourceKey(this.line().source));
    this.closed.emit();
  }

  protected async copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(logText(this.line()));
      this.copied.set(true);
    } catch {
      this.toast.showInfo('The phone did not let Flui copy it.');
    }
  }

  protected ask(): void {
    const { source, at } = this.line();
    if (!this.chat.start(questionAbout(source.name, at))) {
      this.toast.showInfo('Flui is still answering. Ask again in a moment.');
      return;
    }
    void this.router.navigateByUrl('/assistant');
  }
}
