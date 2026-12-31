import { Component, computed, input, signal } from '@angular/core';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlStatus } from '../../../ui/primitives/status';
import {
  SHOWN_LIVE_MS,
  chartOf,
  distance,
  goodFor,
  readLive,
  readPast,
  showMs,
} from './network-speed.logic';
import { LiveSample, PastSample } from './network-speed.models';
import { NetworkSpeedTestComponent } from './network-speed-test.component';

const DAY_MS = 24 * 60 * 60_000;

@Component({
  selector: 'app-network-link-detail',
  imports: [FlPanel, FlStatus, NetworkSpeedTestComponent],
  host: { class: 'block' },
  template: `
    <fl-panel [title]="title()" data-testid="link-detail">
      @if (reading()) {
        <fl-status panelActions [tone]="far().tone" [label]="far().label" />
      }
      @if (reading()) {
        <div class="flex flex-col gap-6 text-fl-body">
          <dl class="m-0 grid grid-cols-2 gap-x-8 gap-y-5 sm:grid-cols-3">
            @for (fact of facts(); track fact.name) {
              <div>
                <dt class="text-fl-ink-muted">{{ fact.name }}</dt>
                <dd class="m-0 text-2xl font-semibold fl-num" [attr.data-testid]="fact.id">
                  {{ fact.value }}
                </dd>
              </div>
            }
          </dl>
          <div class="grid gap-x-10 gap-y-6 lg:grid-cols-2">
            <section class="flex min-w-0 flex-col gap-3">
              <div class="flex items-center justify-between gap-3">
                <h3 class="m-0 text-fl-body font-semibold">Reply time</h3>
                <div class="fl-segmented" role="group" aria-label="Period">
                  <button type="button" [attr.aria-pressed]="!day()" (click)="showDay.set(false)">
                    1 min
                  </button>
                  <button
                    type="button"
                    data-testid="period-day"
                    [attr.aria-pressed]="day()"
                    (click)="showDay.set(true)"
                  >
                    24 h
                  </button>
                </div>
              </div>
              @if (chart(); as c) {
                <svg
                  viewBox="0 0 300 100"
                  preserveAspectRatio="none"
                  role="img"
                  class="block h-32 w-full border-b border-fl-border"
                  [attr.aria-label]="'From ' + ms(c.best) + ' to ' + ms(c.worst) + ' milliseconds'"
                >
                  @for (line of c.lines; track $index) {
                    <polyline
                      [attr.points]="line"
                      fill="none"
                      stroke="var(--fl-accent)"
                      stroke-width="2"
                      vector-effect="non-scaling-stroke"
                    />
                  }
                </svg>
                <div class="flex justify-between gap-3 text-fl-caption text-fl-ink-muted">
                  <span>{{ day() ? '24 hours ago' : '1 minute ago' }}</span>
                  <span>Best {{ ms(c.best) }} ms, worst {{ ms(c.worst) }} ms</span>
                  <span>Now</span>
                </div>
              } @else {
                <p class="m-0 text-fl-ink-muted">
                  {{
                    day() ? 'Measured every 15 minutes. Come back in a while.' : 'No live measure.'
                  }}
                </p>
              }
            </section>
            @if (uses().length) {
              <section class="flex flex-col gap-3">
                <h3 class="m-0 text-fl-body font-semibold">Good for</h3>
                @for (use of uses(); track use.what) {
                  <div class="flex justify-between gap-4 border-b border-fl-border pb-3">
                    <span>{{ use.what }}</span>
                    <fl-status class="shrink-0" [tone]="use.says.tone" [label]="use.says.label" />
                  </div>
                }
              </section>
            }
          </div>
          @if (test(); as t) {
            <app-network-speed-test [link]="t.link" [from]="t.from" [to]="t.to" />
          }
        </div>
      } @else {
        <p class="m-0 text-fl-ink-muted" role="status">
          {{ waiting() ? 'Waiting for the first answer…' : 'Not measured yet.' }}
        </p>
      }
    </fl-panel>
  `,
})
export class NetworkLinkDetailComponent {
  readonly title = input.required<string>();
  readonly live = input.required<LiveSample[]>();
  readonly past = input.required<PastSample[]>();
  readonly waiting = input(false);
  /** Null for who may not test it. */
  readonly test = input<{ link: string; from: string; to: string } | null>(null);

  protected readonly ms = showMs;
  protected readonly showDay = signal<boolean | null>(null);
  /** The day, until there is something live to show. */
  protected readonly day = computed(() => this.showDay() ?? this.live().length === 0);
  protected readonly reading = computed(() => readLive(this.live()) ?? readPast(this.past()));
  protected readonly far = computed(() => distance(this.reading()?.ms ?? null));
  protected readonly uses = computed(() => goodFor(this.reading()?.ms ?? null));

  protected readonly facts = computed(() => {
    const r = this.reading();
    if (!r) return [];
    return [
      { id: 'reply', name: 'Reply time', value: r.ms === null ? '—' : `${showMs(r.ms)} ms` },
      {
        id: 'changes',
        name: 'Changes by',
        value: r.changesBy === null ? '—' : `± ${r.changesBy.toFixed(1)} ms`,
      },
      { id: 'lost', name: 'Lost on the way', value: `${Number(r.lost.toFixed(1))}%` },
    ];
  });

  protected readonly chart = computed(() => {
    if (this.day()) {
      const now = Date.now();
      return chartOf(this.past(), now - DAY_MS, now);
    }
    const last = this.live().at(-1);
    if (!last) return null;
    const to = Date.parse(last.at);
    return chartOf(this.live(), to - SHOWN_LIVE_MS, to);
  });
}
