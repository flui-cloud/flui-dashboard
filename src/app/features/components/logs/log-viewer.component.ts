import {
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { provideIcons } from '@ng-icons/core';
import { lucideDownload, lucidePause, lucidePlay, lucideX } from '@ng-icons/lucide';
import { MaskModeService } from '../../../core/services/mask-mode.service';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlSearchInput, FlSegmented } from '../../../ui/patterns/filter-bar';
import { FlEmptyState, FlErrorState, FlLoadingState } from '../../../ui/patterns/states';
import { FlButton } from '../../../ui/primitives/button';
import { FlIcon } from '../../../ui/primitives/icon';
import {
  LOG_FLOORS,
  LOG_RANGES,
  LogEvent,
  LogFloor,
  LogLine,
  LogRange,
  logText,
  saySpan,
  sourceKey,
  typedWords,
} from '../../model/log.models';
import { LogBook } from '../../service/log-book';
import { LogDateRangePickerComponent } from '../application/log-date-range-picker.component';
import { LogChartComponent } from './log-chart.component';
import { LogLinesComponent } from './log-lines.component';
import { LogSourcesComponent } from './log-sources.component';

const TYPING_MS = 400;

/** Everything a page of lines has: what to look for, when, how much was written, and the lines. */
@Component({
  selector: 'app-log-viewer',
  imports: [
    FlAlert,
    FlButton,
    FlEmptyState,
    FlErrorState,
    FlIcon,
    FlLoadingState,
    FlSearchInput,
    FlSegmented,
    LogChartComponent,
    LogDateRangePickerComponent,
    LogLinesComponent,
    LogSourcesComponent,
  ],
  providers: [provideIcons({ lucideDownload, lucidePause, lucidePlay, lucideX })],
  host: { class: 'fl-stack' },
  template: `
    @if (mask.enabled()) {
      <fl-alert
        tone="warning"
        title="Mask mode cannot protect log content"
        data-testid="mask-mode-log-banner"
        >Do not share this screen.</fl-alert
      >
    }
    <div class="fl-logbar" role="search" aria-label="What to show">
      <ng-content select="[logPick]" />
      <fl-search-input
        class="fl-input--lg fl-logbar__search"
        label="Search what was written"
        placeholder="Search what was written"
        [value]="words()"
        (valueChange)="typed($event)"
      />
      <fl-segmented
        class="fl-segmented--lg"
        label="How serious"
        [options]="floors"
        [value]="book.floor()"
        (valueChange)="book.setFloor(asFloor($event))"
      />
      <span class="fl-select-wrap">
        <select
          #range
          class="fl-select"
          aria-label="When"
          (change)="when(range)"
          data-testid="log-range"
        >
          @for (range of ranges; track range.value) {
            <option [value]="range.value" [selected]="!book.span() && book.range() === range.value">
              {{ range.label }}
            </option>
          }
          @if (book.span()) {
            <option value="" hidden selected>These dates</option>
          }
          <option value="between">Choose dates</option>
        </select>
        @if (dates()) {
          <span class="fl-logbar__dates fl-popover" (keydown.escape)="closeDates(range)">
            <app-log-date-range-picker
              (rangeSelected)="between($event)"
              (cancelled)="closeDates(range)"
            />
          </span>
        }
      </span>
      <button
        flButton
        type="button"
        [iconOnly]="true"
        aria-label="Download these lines"
        title="Download these lines"
        [disabled]="!book.lines().length"
        (click)="download()"
      >
        <fl-icon name="lucideDownload" />
      </button>
      <button
        flButton
        type="button"
        class="fl-logbar__live"
        [attr.aria-pressed]="book.following()"
        [title]="book.following() ? 'Stop following' : 'Follow what is written now'"
        (click)="book.setLive(!book.following())"
        data-testid="log-live"
      >
        @if (book.following()) {
          <i></i>Live
        } @else {
          <fl-icon name="lucidePlay" [size]="14" />Go live
        }
      </button>
    </div>
    @if (book.shownSpan(); as span) {
      <div class="fl-row" data-testid="log-span">
        <button type="button" class="fl-logchip" (click)="book.wholeTime()">
          {{ sayWhen(span) }}<fl-icon name="lucideX" [size]="14" />
          <span class="fl-sr">Show all the time again</span>
        </button>
      </div>
    }
    <div class="fl-logs fl-panel" [class.has-sources]="sided()">
      @if (sided()) {
        <app-log-sources [book]="book" />
      }
      <div class="fl-logs__main">
        <ng-content select="[logLanes]" />
        @if (book.overview()) {
          <app-log-chart
            [overview]="book.overview()"
            [events]="book.events()"
            [part]="book.part()"
            [now]="!book.span()"
            (chosen)="book.setPart($event)"
            (reveal)="show($event)"
          />
        }
        <span #top class="fl-logs__top"></span>
        @if (book.unseen()) {
          <button type="button" class="fl-logs__new" (click)="toTop()" data-testid="log-new">
            {{ book.unseen() }} new {{ book.unseen() === 1 ? 'line' : 'lines' }}
          </button>
        }
        @switch (book.state()) {
          @case ('coming') {
            <fl-loading-state [rows]="8" />
          }
          @case ('refused') {
            <fl-empty-state title="You cannot read these logs" [compact]="true" />
          }
          @case ('old') {
            <fl-empty-state
              title="Too long ago"
              body="Lines are kept for 7 days."
              [compact]="true"
            />
          }
          @case ('failed') {
            <fl-error-state title="The logs cannot be read right now" (retry)="book.reload()" />
          }
          @default {
            <app-log-lines
              [rows]="book.rows()"
              [named]="named()"
              [copies]="book.copies()"
              [class.is-old]="book.loading()"
              (around)="book.aroundMoment($event.at)"
              (only)="onlyOf($event)"
            />
            @if (!book.rows().length) {
              <fl-empty-state [title]="book.nothing()" [body]="nothingMore()" [compact]="true" />
            } @else if (book.before()) {
              <div class="fl-logs__end">
                <button
                  flButton
                  size="sm"
                  type="button"
                  [disabled]="book.loading()"
                  (click)="book.earlier()"
                  data-testid="log-earlier"
                >
                  Earlier lines
                </button>
                @if (book.failedOnce()) {
                  <span role="status">They did not come. Try again.</span>
                }
              </div>
            }
          }
        }
      </div>
    </div>
  `,
})
export class LogViewerComponent {
  readonly book = inject(LogBook);
  protected readonly mask = inject(MaskModeService);
  readonly picks = input(false);
  protected readonly sided = computed(
    () => this.picks() && !['failed', 'old', 'refused'].includes(this.book.state()),
  );
  readonly named = input<'source' | 'part'>('source');
  readonly file = input('logs');

  protected readonly floors = LOG_FLOORS;
  protected readonly ranges = LOG_RANGES;
  protected readonly sayWhen = saySpan;
  protected readonly dates = signal(false);
  protected readonly words = linkedSignal<string, string>({
    source: this.book.search,
    computation: typedWords,
  });
  private readonly list = viewChild(LogLinesComponent);
  private readonly reading = computed(() => !!this.list()?.opened());
  protected readonly asFloor = (value: string) => value as LogFloor;
  private readonly top = viewChild.required<ElementRef<HTMLElement>>('top');
  private atTop = true;
  private typing: ReturnType<typeof setTimeout> | undefined;

  protected readonly nothingMore = computed(() => {
    if (this.book.picks()?.size === 0)
      return 'Pick an application or a server to read what it wrote.';
    return this.book.span() || this.book.part()
      ? 'In that stretch of time.'
      : LOG_RANGES.find((r) => r.value === this.book.range())!.label + '.';
  });

  constructor() {
    const gone = inject(DestroyRef);
    effect(() => {
      this.reading();
      untracked(() => this.hold());
    });
    gone.onDestroy(() => clearTimeout(this.typing));
    afterNextRender(() => {
      const watch = new IntersectionObserver(([seen]) => {
        this.atTop = seen.isIntersecting || seen.boundingClientRect.top > 0;
        this.hold();
      });
      watch.observe(this.top().nativeElement);
      gone.onDestroy(() => watch.disconnect());
    });
  }

  protected hold(): void {
    this.book.hold(!this.atTop || this.reading());
  }

  protected typed(words: string): void {
    this.words.set(words);
    clearTimeout(this.typing);
    this.typing = setTimeout(() => this.book.setSearch(words), TYPING_MS);
  }

  protected when(select: HTMLSelectElement): void {
    if (select.value !== 'between') {
      this.dates.set(false);
      this.book.setRange(select.value as LogRange);
      return;
    }
    // The list goes back to what is shown, so that the dates can be chosen again.
    select.value = this.book.span() ? '' : this.book.range();
    this.dates.set(true);
  }

  protected closeDates(select: HTMLSelectElement): void {
    this.dates.set(false);
    select.focus();
  }

  protected between({ start, end }: { start: string; end: string }): void {
    this.dates.set(false);
    this.book.setSpan({ from: start, to: end });
  }

  protected onlyOf(line: LogLine): void {
    this.book.only(sourceKey(line.source));
  }

  protected show(event: LogEvent): void {
    const row = document.getElementById(`log-${event.id}`);
    if (row) row.scrollIntoView({ block: 'center', behavior: 'smooth' });
    else this.book.aroundMoment(event.at);
  }

  protected toTop(): void {
    this.book.show();
    this.top().nativeElement.scrollIntoView({ block: 'center' });
  }

  protected download(): void {
    const text = [...this.book.lines()].reverse().map(logText).join('\n');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
    link.download = `${this.file()}-${new Date().toISOString().slice(0, 19).replaceAll(':', '')}.txt`;
    link.click();
    URL.revokeObjectURL(link.href);
  }
}
