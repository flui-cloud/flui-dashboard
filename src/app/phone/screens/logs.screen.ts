import {
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { combineLatest } from 'rxjs';
import { MaskModeService } from '../../core/services/mask-mode.service';
import { LogChartComponent } from '../../features/components/logs/log-chart.component';
import {
  LOG_FLOORS,
  LOG_RANGES,
  LogLine,
  askedIn,
  sayMoment,
  saySpan,
  typedWords,
} from '../../features/model/log.models';
import { LogBook } from '../../features/service/log-book';
import { FlIcon } from '../../ui/primitives/icon';
import { PhoneBar } from '../ui/bar';
import { PHONE_ICONS } from '../ui/icons';
import { PhoneLogEvent } from '../ui/log-event';
import { PhoneLogLine } from '../ui/log-line';
import { PhoneLogPick } from '../ui/log-pick';
import { PhoneWaiting } from '../ui/waiting';

const TYPING_MS = 400;
/** As near to the top as this, new lines may push the others down. */
const AT_THE_TOP = 24;

/** What was written, by everything or by one application, with what happened meanwhile. */
@Component({
  selector: 'app-logs-screen',
  imports: [
    FlIcon,
    LogChartComponent,
    PhoneBar,
    PhoneLogEvent,
    PhoneLogLine,
    PhoneLogPick,
    PhoneWaiting,
  ],
  providers: [PHONE_ICONS, LogBook],
  host: { class: 'fa-screen' },
  template: `
    <app-bar title="Logs" [back]="app() ? '/apps/applications/' + app() : '/monitor'">
      <button
        type="button"
        class="fa-round"
        aria-label="Choose what to show"
        (click)="choosing.set(true)"
        data-testid="sources"
      >
        <fl-icon name="lucideSlidersHorizontal" [size]="20" />
        @if (book.picks()) {
          <span class="fa-round__dot"></span>
        }
      </button>
    </app-bar>
    <label class="fa-search fa-search--ground">
      <fl-icon name="lucideSearch" [size]="20" />
      <input
        #field
        type="search"
        aria-label="Search the logs"
        placeholder="Search"
        [value]="words()"
        (input)="typed(field.value)"
        data-testid="search"
      />
    </label>
    <div class="fa-chips fa-chips--tight" role="group" aria-label="What to show">
      @if (book.shownSpan(); as span) {
        <button type="button" class="fa-chip" (click)="book.wholeTime()" data-testid="span">
          {{ sayWhen(span) }}<fl-icon name="lucideX" [size]="16" />
          <span class="fl-sr">Show all the time again</span>
        </button>
      }
      @for (one of floors; track one.value) {
        <button
          type="button"
          class="fa-chip"
          [attr.aria-pressed]="book.floor() === one.value"
          (click)="book.setFloor(one.value)"
          [attr.data-testid]="'floor-' + one.value"
        >
          {{ one.label }}
        </button>
      }
      @if (!book.shownSpan()) {
        <button type="button" class="fa-chip" (click)="choosing.set(true)" data-testid="range">
          {{ range() }}<fl-icon name="lucideChevronDown" [size]="16" />
        </button>
      }
    </div>
    <div #body class="fa-body fa-logs" (scroll)="hold()">
      @if (mask.enabled()) {
        <p class="fa-note fa-logs__masked">
          Logs are shown as they are, nothing in them is masked.
        </p>
      }
      @if (book.overview()) {
        <app-log-chart
          [overview]="book.overview()"
          [part]="book.part()"
          [now]="!book.span()"
          [chooses]="false"
        />
      }
      @switch (book.state()) {
        @case ('coming') {
          <app-waiting style="padding: 0 24px" [rows]="7" [tall]="true" />
        }
        @case ('here') {
          @for (row of book.rows(); track row.key) {
            @if (row.kind === 'event') {
              <app-log-event class="fa-logs__event" [event]="row.event" />
            } @else {
              <button
                type="button"
                class="fa-log"
                [attr.data-level]="row.line.level"
                (click)="open(row.line)"
                data-testid="line"
              >
                <span class="fa-log__top">
                  <span class="fa-log__time">{{ says(row.line) }}</span>
                  @if (row.line.times > 1) {
                    <span class="fa-log__times">{{ row.line.times }} times</span>
                  }
                </span>
                <span class="fa-log__text">{{ row.line.text }}</span>
              </button>
            }
          } @empty {
            <div class="fa-empty">
              <span class="fa-disc fa-disc--large"
                ><fl-icon
                  [name]="book.floor() === 'all' ? 'lucideAlignLeft' : 'lucideCheck'"
                  [size]="32"
              /></span>
              <h2 class="fa-empty__title">{{ book.nothing() }}</h2>
            </div>
          }
          @if (book.before()) {
            <button
              type="button"
              class="fa-btn fa-btn--soft fa-logs__more"
              [disabled]="book.loading()"
              (click)="book.earlier()"
              data-testid="earlier"
            >
              {{ book.failedOnce() ? 'They did not come. Try again' : 'Earlier lines' }}
            </button>
          }
        }
        @default {
          <div class="fa-empty">
            <span class="fa-disc fa-disc--large"
              ><fl-icon
                [name]="book.state() === 'refused' ? 'lucideLock' : 'lucideCloudOff'"
                [size]="32"
            /></span>
            <h2 class="fa-empty__title">
              {{ unread[book.state()] }}
            </h2>
            @if (book.state() === 'old') {
              <p class="fa-muted">Lines are kept for 7 days.</p>
            }
            @if (book.state() === 'failed') {
              <button type="button" class="fa-btn" (click)="book.reload()">Try again</button>
            }
          </div>
        }
      }
    </div>
    @if (book.state() === 'here') {
      <button
        type="button"
        class="fa-live"
        [attr.aria-pressed]="book.following()"
        (click)="live()"
        data-testid="live"
      >
        @if (book.unseen(); as n) {
          <fl-icon name="lucideArrowUp" [size]="18" />{{ n }} new {{ n === 1 ? 'line' : 'lines' }}
        } @else if (book.following()) {
          <i></i>Live
        } @else {
          <fl-icon name="lucidePlay" [size]="18" />Go live
        }
      </button>
    }
    @if (choosing()) {
      <app-log-pick [whose]="!app()" (closed)="choosing.set(false)" />
    }
    @if (opened(); as line) {
      <app-log-line [line]="line" [many]="!app()" (closed)="open(null)" />
    }
  `,
})
export class LogsScreen {
  protected readonly book = inject(LogBook);
  protected readonly mask = inject(MaskModeService);
  private readonly route = inject(ActivatedRoute);
  private readonly body = viewChild.required<ElementRef<HTMLElement>>('body');
  private readonly asked = toSignal(
    combineLatest([this.route.paramMap, this.route.queryParamMap]),
    { requireSync: true },
  );
  private typing: ReturnType<typeof setTimeout> | undefined;

  protected readonly app = computed(() => this.asked()[0].get('id'));
  protected readonly floors = LOG_FLOORS;
  protected readonly sayWhen = saySpan;
  protected readonly unread: Record<string, string> = {
    refused: 'You cannot read these logs',
    old: 'Too long ago',
    failed: 'The logs cannot be read right now',
  };
  protected readonly words = linkedSignal<string, string>({
    source: this.book.search,
    computation: typedWords,
  });
  protected readonly choosing = signal(false);
  protected readonly opened = signal<LogLine | null>(null);
  protected readonly range = computed(
    () => LOG_RANGES.find((r) => r.value === this.book.range())!.label,
  );

  constructor() {
    effect(() => {
      const [path, query] = this.asked();
      const id = path.get('id');
      untracked(() => {
        clearTimeout(this.typing);
        this.opened.set(null);
        this.book.open(id ? { applications: [id] } : {}, askedIn(query));
      });
    });
    inject(DestroyRef).onDestroy(() => clearTimeout(this.typing));
  }

  protected says({ at, source }: LogLine): string {
    return this.app() ? sayMoment(at) : `${sayMoment(at)} · ${source.name}`;
  }

  protected typed(words: string): void {
    this.words.set(words);
    clearTimeout(this.typing);
    this.typing = setTimeout(() => this.book.setSearch(words), TYPING_MS);
  }

  protected open(line: LogLine | null): void {
    this.opened.set(line);
    this.hold();
  }

  protected hold(): void {
    this.book.hold(!!this.opened() || this.body().nativeElement.scrollTop > AT_THE_TOP);
  }

  protected live(): void {
    if (this.book.unseen()) {
      this.book.show();
      this.body().nativeElement.scrollTo({ top: 0 });
      return;
    }
    this.book.setLive(!this.book.following());
  }
}
