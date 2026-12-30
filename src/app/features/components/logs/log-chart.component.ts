import { Component, computed, input, output, signal } from '@angular/core';
import { provideIcons } from '@ng-icons/core';
import {
  lucideCircleCheck,
  lucideCircleX,
  lucideLogIn,
  lucideRefreshCw,
  lucideRocket,
  lucideTriangleAlert,
} from '@ng-icons/lucide';
import { LogOverviewDto } from '../../../core/api/model/logOverviewDto';
import { FlIcon } from '../../../ui/primitives/icon';
import { LogEvent, Span, eventIcon, eventTone, sayMoment } from '../../model/log.models';

export const EVENT_ICONS = {
  lucideCircleCheck,
  lucideCircleX,
  lucideLogIn,
  lucideRefreshCw,
  lucideRocket,
  lucideTriangleAlert,
};

const TALLEST = 48;
const SEEN = 3;
/** Closer than this, in hundredths of the chart, two marks would cover each other. */
const APART = 3;
const ROOM_FOR_WORDS = 15;

const tall = (n: number, most: number) => (n ? Math.max(SEEN, (n / most) * TALLEST) : 0);

/** How much was written over time, how much of it was wrong, and what happened when. */
@Component({
  selector: 'app-log-chart',
  imports: [FlIcon],
  providers: [provideIcons(EVENT_ICONS)],
  host: { class: 'fl-logchart' },
  template: `
    @if (onlyWrong()) {
      <p class="fl-logchart__note" data-testid="log-only-wrong">
        The chart counts errors and warnings only
      </p>
    }
    <div
      class="fl-logchart__bars"
      role="img"
      [attr.aria-label]="says()"
      [class.is-choosing]="chooses()"
      (pointerdown)="start($event)"
      (pointermove)="move($event)"
      (pointerup)="end()"
      (pointercancel)="drag.set(null)"
      data-testid="log-bars"
    >
      @for (bar of bars(); track bar.at; let i = $index) {
        <span [title]="bar.says" [class.is-out]="isOut(i)">
          <i class="is-bad" [style.height.px]="bar.errors"></i>
          <i class="is-warn" [style.height.px]="bar.warnings"></i>
          <i [style.height.px]="bar.others"></i>
        </span>
      }
    </div>
    <div class="fl-logchart__marks">
      <span class="fl-logchart__end">{{ firstMoment() }}</span>
      <span class="fl-logchart__end is-last">{{ lastMoment() }}</span>
      @for (mark of marks(); track mark.event.id) {
        <button
          type="button"
          class="fl-logchart__mark"
          [class]="'is-' + mark.tone"
          [class.is-left]="mark.at > 80"
          [style.left.%]="mark.at"
          [title]="mark.event.title"
          [attr.aria-label]="mark.event.title"
          (click)="reveal.emit(mark.event)"
          data-testid="log-mark"
        >
          <fl-icon [name]="mark.icon" [size]="13" />
          @if (mark.words) {
            <span>{{ mark.event.short }}</span>
          }
        </button>
      }
    </div>
  `,
})
export class LogChartComponent {
  readonly overview = input<LogOverviewDto | null>(null);
  readonly events = input<readonly LogEvent[]>([]);
  readonly part = input<Span | null>(null);
  readonly now = input(true);
  readonly chooses = input(true);
  readonly chosen = output<Span>();
  readonly reveal = output<LogEvent>();

  protected readonly drag = signal<{ from: number; to: number } | null>(null);
  private box: DOMRect | null = null;

  private readonly buckets = computed(() => this.overview()?.buckets ?? []);
  private readonly stepMs = computed(() => (this.overview()?.step ?? 60) * 1_000);
  private readonly start0 = computed(() => Date.parse(this.buckets()[0]?.at ?? ''));
  private readonly whole = computed(() => this.buckets().length * this.stepMs());

  protected readonly onlyWrong = computed(() => this.overview()?.everyLine === false);

  protected readonly bars = computed(() => {
    const most = Math.max(1, ...this.buckets().map((b) => b.errors + b.warnings + b.others));
    return this.buckets().map((b) => ({
      at: b.at,
      errors: tall(b.errors, most),
      warnings: tall(b.warnings, most),
      others: tall(b.others, most),
      says: `${sayMoment(b.at, Date.now(), false)}: ${counted(b)}`,
    }));
  });

  protected readonly says = computed(() => {
    const total = this.buckets().reduce(
      (sum, b) => ({
        errors: sum.errors + b.errors,
        warnings: sum.warnings + b.warnings,
        others: sum.others + b.others,
      }),
      { errors: 0, warnings: 0, others: 0 },
    );
    return `Written over time: ${counted(total)}`;
  });

  protected readonly firstMoment = computed(() => {
    const from = this.overview()?.from;
    return from ? sayMoment(from, Date.now(), false) : '';
  });
  protected readonly lastMoment = computed(() => {
    const to = this.overview()?.to;
    if (!to) return '';
    return this.now() ? 'Now' : sayMoment(to, Date.now(), false);
  });

  /** The gravest first where they crowd; words only where they fit. */
  protected readonly marks = computed(() => {
    const placed = this.events()
      .filter((e) => e.kind !== 'solved')
      .map((event) => ({
        event,
        icon: eventIcon(event),
        tone: eventTone(event),
        at: ((Date.parse(event.at) - this.start0()) / this.whole()) * 100,
      }))
      .filter(({ at }) => at >= 0 && at <= 100)
      .sort((a, b) => GRAVITY[a.tone] - GRAVITY[b.tone]);
    const kept: typeof placed = [];
    for (const mark of placed) {
      if (kept.every((other) => Math.abs(other.at - mark.at) >= APART)) kept.push(mark);
    }
    kept.sort((a, b) => a.at - b.at);
    return kept.map((mark, i) => {
      const next = kept[i + 1]?.at ?? 100;
      const before = kept[i - 1]?.at ?? 0;
      const room = mark.at > 80 ? mark.at - before : next - mark.at;
      return { ...mark, words: room >= ROOM_FOR_WORDS };
    });
  });

  protected isOut(i: number): boolean {
    const drag = this.drag();
    if (drag) return i < Math.min(drag.from, drag.to) || i > Math.max(drag.from, drag.to);
    const part = this.part();
    if (!part) return false;
    const at = this.start0() + i * this.stepMs();
    return at + this.stepMs() <= Date.parse(part.from) || at >= Date.parse(part.to);
  }

  protected start(event: PointerEvent): void {
    if (!this.chooses() || !this.buckets().length || event.button > 0) return;
    const bars = event.currentTarget as HTMLElement;
    this.box = bars.getBoundingClientRect();
    bars.setPointerCapture(event.pointerId);
    const i = this.indexAt(event);
    this.drag.set({ from: i, to: i });
  }

  protected move(event: PointerEvent): void {
    const drag = this.drag();
    if (drag) this.drag.set({ ...drag, to: this.indexAt(event) });
  }

  protected end(): void {
    const drag = this.drag();
    this.drag.set(null);
    if (!drag) return;
    const [a, b] = [Math.min(drag.from, drag.to), Math.max(drag.from, drag.to)];
    this.chosen.emit({
      from: new Date(this.start0() + a * this.stepMs()).toISOString(),
      to: new Date(this.start0() + (b + 1) * this.stepMs()).toISOString(),
    });
  }

  private indexAt({ clientX }: PointerEvent): number {
    const { left, width } = this.box!;
    const n = this.buckets().length;
    return Math.min(n - 1, Math.max(0, Math.floor(((clientX - left) / width) * n)));
  }
}

const GRAVITY = { bad: 0, warn: 1, plain: 2 };

function counted({
  errors,
  warnings,
  others,
}: {
  errors: number;
  warnings: number;
  others: number;
}) {
  const said = (n: number, one: string) =>
    n ? [`${n.toLocaleString('en-GB')} ${n === 1 ? one : one + 's'}`] : [];
  return (
    [...said(errors, 'error'), ...said(warnings, 'warning'), ...said(others, 'other line')].join(
      ', ',
    ) || 'nothing'
  );
}
