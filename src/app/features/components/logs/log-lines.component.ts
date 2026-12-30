import { Component, computed, inject, input, output, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { provideIcons } from '@ng-icons/core';
import {
  lucideCheck,
  lucideClock,
  lucideCopy,
  lucideListFilter,
  lucideSparkles,
} from '@ng-icons/lucide';
import { ToastService } from '../../../shared/services/toast.service';
import { FlKeyValue, FlKvItem } from '../../../ui/patterns/key-value';
import { FlButton } from '../../../ui/primitives/button';
import { FlIcon } from '../../../ui/primitives/icon';
import {
  LEVEL_WORD,
  LogLine,
  LogRow,
  eventIcon,
  eventTone,
  eventWay,
  logText,
  partName,
  sayMoment,
} from '../../model/log.models';
import { ChatStarter } from '../../service/chat-starter';
import { EVENT_ICONS } from './log-chart.component';

const COPIED_MS = 1_500;

/** Lines, and what happened between them. A line opens whole, with what can be done from there. */
@Component({
  selector: 'app-log-lines',
  imports: [RouterLink, FlButton, FlIcon, FlKeyValue, FlKvItem],
  providers: [
    provideIcons({
      ...EVENT_ICONS,
      lucideCheck,
      lucideClock,
      lucideCopy,
      lucideListFilter,
      lucideSparkles,
    }),
  ],
  host: { class: 'fl-loglines', '[class.is-alone]': '!wide()' },
  template: `
    @for (row of rows(); track row.key) {
      @if (row.kind === 'event') {
        @let event = row.event;
        <div class="fl-logevent" [id]="'log-' + event.id" data-testid="log-event">
          <time class="fl-logline__at" [attr.datetime]="event.at">{{ moment(event.at) }}</time>
          <fl-icon [name]="icon(event)" [size]="16" [class]="'is-' + tone(event)" />
          <span class="fl-logevent__says">
            <b>{{ event.title }}</b>
            @if (event.detail) {
              <span>{{ event.detail }}</span>
            }
          </span>
          @if (way(event); as to) {
            <a class="fl-link" [routerLink]="to.link" [queryParams]="to.query">{{ to.label }}</a>
          }
        </div>
      } @else {
        @let line = row.line;
        <button
          type="button"
          class="fl-logline"
          [attr.aria-expanded]="opened() === row.key"
          (click)="toggle(row.key)"
          data-testid="log-line"
        >
          <span class="fl-logline__at">{{ moment(line.at) }}</span>
          @if (wide()) {
            <span class="fl-logline__who">{{ who(line) }}</span>
          }
          <span class="fl-logline__level" [attr.data-level]="line.level">{{
            words[line.level]
          }}</span>
          <span class="fl-logline__text">{{ line.text }}</span>
          @if (line.times > 1) {
            <span class="fl-logline__times">{{ line.times }} times</span>
          }
        </button>
        @if (opened() === row.key) {
          <div class="fl-logline__more" data-testid="log-more">
            <pre tabindex="0" role="region" aria-label="The whole line">{{ line.text }}</pre>
            <fl-key-value class="fl-kv--compact">
              @if (line.times > 1) {
                <fl-kv-item key="Since">{{ moment(line.firstAt) }}</fl-kv-item>
              }
              @if (line.part) {
                <fl-kv-item
                  [key]="line.source.kind === 'application' ? 'Copy' : 'Written by'"
                  [mono]="true"
                  >{{ line.part }}</fl-kv-item
                >
              }
              @for (field of fieldsOf(line); track field[0]) {
                <fl-kv-item [key]="field[0]" [mono]="true">{{ field[1] }}</fl-kv-item>
              }
            </fl-key-value>
            <div class="fl-row">
              <button flButton size="sm" type="button" (click)="around.emit(line)">
                <fl-icon name="lucideClock" [size]="14" />Around this moment
              </button>
              @if (named() === 'source') {
                <button flButton size="sm" type="button" (click)="only.emit(line)">
                  <fl-icon name="lucideListFilter" [size]="14" />Only {{ line.source.name }}
                </button>
              }
              <button flButton size="sm" type="button" (click)="copy(row.key, line)">
                <fl-icon
                  [name]="copied() === row.key ? 'lucideCheck' : 'lucideCopy'"
                  [size]="14"
                />{{ copied() === row.key ? 'Copied' : 'Copy the line' }}
              </button>
              @if (chat.ready()) {
                <button flButton size="sm" type="button" (click)="ask(line)" data-testid="log-ask">
                  <fl-icon name="lucideSparkles" [size]="14" />Ask Flui
                </button>
              }
            </div>
          </div>
        }
      }
    }
  `,
})
export class LogLinesComponent {
  protected readonly chat = inject(ChatStarter);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  readonly rows = input.required<readonly LogRow[]>();
  /** What stands beside the time: who wrote, or which part of what the page is about. */
  readonly named = input<'source' | 'part'>('source');
  readonly copies = input<readonly string[]>([]);
  readonly around = output<LogLine>();
  readonly only = output<LogLine>();

  private readonly chosen = signal<string | null>(null);
  /** The line somebody is reading, as long as it is in the list. */
  readonly opened = computed(() => {
    const key = this.chosen();
    return key && this.rows().some((row) => row.key === key) ? key : null;
  });
  protected readonly copied = signal<string | null>(null);
  protected readonly words = LEVEL_WORD;
  protected readonly icon = eventIcon;
  protected readonly tone = eventTone;
  protected readonly way = eventWay;
  protected readonly moment = (at: string) => sayMoment(at);
  protected readonly fieldsOf = (line: LogLine) => Object.entries(line.fields ?? {});

  /** An application with one copy needs no column that says so on every line. */
  protected readonly wide = computed(
    () =>
      this.named() === 'source' ||
      this.copies().length > 1 ||
      this.rows().some((row) => row.kind === 'line' && row.line.source.kind !== 'application'),
  );

  protected who(line: LogLine): string {
    return this.named() === 'source' ? line.source.name : partName(line, this.copies());
  }

  protected toggle(key: string): void {
    this.chosen.set(this.opened() === key ? null : key);
  }

  protected async copy(key: string, line: LogLine): Promise<void> {
    try {
      await navigator.clipboard.writeText(logText(line));
    } catch {
      this.toast.showInfo('The browser did not let Flui copy it.');
      return;
    }
    this.copied.set(key);
    setTimeout(() => this.copied.set(null), COPIED_MS);
  }

  /** The question names the moment and not the words: a line of a log is not something a person said. */
  protected ask({ source, at }: LogLine): void {
    if (!this.chat.start(questionAbout(source.name, at))) {
      this.toast.showInfo('Flui is still answering. Ask again in a moment.');
      return;
    }
    void this.router.navigateByUrl('/assistant');
  }
}

export const questionAbout = (name: string, at: string): string =>
  `What happened to ${name} around ${at}? Look at what was written then.`;
