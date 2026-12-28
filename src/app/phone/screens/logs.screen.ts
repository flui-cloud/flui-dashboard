import { Component, DestroyRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { combineLatest, map } from 'rxjs';
import { MaskModeService } from '../../core/services/mask-mode.service';
import { poll } from '../../core/state/poll';
import {
  ALL_LOG_LEVELS,
  ApplicationLogsService,
  LogTimeRangeValue,
} from '../../features/service/application-logs.service';
import { FlIcon } from '../../ui/primitives/icon';
import { PhoneBar } from '../ui/bar';
import { PHONE_ICONS } from '../ui/icons';

const LOOK_AGAIN_MS = 10_000;
const PAUSE_MS = 400;
const SHOWN = 200;
const FURTHER: Partial<Record<LogTimeRangeValue, { to: LogTimeRangeValue; says: string }>> = {
  '1h': { to: '24h', says: 'Show the last 24 hours' },
  '24h': { to: '7d', says: 'Show the last 7 days' },
};

/** What an application writes, the newest first. A line opens whole at a touch. */
@Component({
  selector: 'app-logs-screen',
  imports: [FlIcon, PhoneBar],
  providers: [PHONE_ICONS],
  host: { class: 'fa-screen' },
  template: `
    <app-bar title="Logs" [back]="'/apps/applications/' + asked().id" />
    <label class="fa-search fa-search--ground">
      <fl-icon name="lucideSearch" [size]="20" />
      <input
        #field
        type="search"
        aria-label="Search the logs"
        placeholder="Search"
        [value]="words()"
        (input)="search(field.value)"
        data-testid="search"
      />
    </label>
    <div class="fa-segments" style="padding-bottom: 8px">
      <button
        type="button"
        class="fa-segment"
        [attr.aria-pressed]="!problems()"
        (click)="only(false)"
      >
        All
      </button>
      <button
        type="button"
        class="fa-segment"
        [attr.aria-pressed]="problems()"
        (click)="only(true)"
        data-testid="problems"
      >
        Problems
      </button>
    </div>
    <div class="fa-body fa-logs">
      @if (mask.enabled()) {
        <p class="fa-note">Logs are shown as they are, nothing in them is masked.</p>
      }
      @for (line of lines(); track line.key) {
        <button
          type="button"
          class="fa-log"
          [attr.data-level]="line.level"
          [attr.aria-expanded]="opened() === line.key"
          (click)="opened.set(opened() === line.key ? null : line.key)"
          data-testid="line"
        >
          <span class="fa-log__time">{{ line.at }}</span>
          <span class="fa-log__text">{{ line.message }}</span>
        </button>
      } @empty {
        @if (logs.loading()) {
          @for (n of [1, 2, 3, 4, 5]; track n) {
            <span class="fa-wait" style="height: 44px; margin: 8px 24px"></span>
          }
        } @else {
          <div class="fa-empty">
            <span class="fa-disc fa-disc--large" [class.fa-disc--good]="!logs.error() && problems()"
              ><fl-icon [name]="icon()" [size]="32"
            /></span>
            <h2 class="fa-empty__title">{{ nothing() }}</h2>
            @if (logs.error()) {
              <button type="button" class="fa-btn" (click)="logs.refresh()">Try again</button>
            }
          </div>
        }
      }
      @if (further(); as more) {
        <button
          type="button"
          class="fa-btn fa-btn--soft"
          style="margin: 16px 24px 24px; flex: none"
          [disabled]="logs.loading()"
          (click)="logs.setPresetRange(more.to)"
          data-testid="further"
        >
          {{ more.says }}
        </button>
      }
    </div>
  `,
})
export class LogsScreen {
  protected readonly logs = inject(ApplicationLogsService);
  protected readonly mask = inject(MaskModeService);
  private readonly route = inject(ActivatedRoute);
  protected readonly asked = toSignal(
    combineLatest([this.route.paramMap, this.route.queryParamMap]).pipe(
      map(([path, query]) => ({
        id: path.get('id') ?? '',
        range: rangeOf(query.get('start'), query.get('end')),
      })),
    ),
    { requireSync: true },
  );
  protected readonly words = signal('');
  protected readonly problems = signal(false);
  protected readonly opened = signal<string | null>(null);
  private typing: ReturnType<typeof setTimeout> | undefined;

  protected readonly lines = computed(() =>
    this.logs
      .logs()
      .map((l, i) => ({ ...l, i, time: Date.parse(l.timestamp) }))
      .sort((a, b) => b.time - a.time || b.i - a.i)
      .slice(0, SHOWN)
      .map((l) => ({
        key: `${l.timestamp} ${l.pod ?? ''} ${l.message}`,
        at: sayTime(l.time),
        level: (l.level ?? '').toLowerCase(),
        message: l.message,
      })),
  );
  protected readonly further = computed(() =>
    this.logs.error() ? null : FURTHER[this.logs.selectedRange()],
  );
  protected readonly icon = computed(() => {
    if (this.logs.error()) return 'lucideCloudOff';
    return this.problems() ? 'lucideCheck' : 'lucideAlignLeft';
  });
  protected readonly nothing = computed(() => {
    if (this.logs.error()) return 'Flui did not answer';
    if (this.logs.search()) return 'Nothing says that';
    return this.problems() ? 'No problems written' : 'Nothing written';
  });

  constructor() {
    effect(() => {
      const { id, range } = this.asked();
      untracked(() => {
        clearTimeout(this.typing);
        this.words.set('');
        this.problems.set(false);
        this.opened.set(null);
        this.logs.clear();
        this.logs.init({ appId: id }, range);
      });
    });
    const screen = inject(DestroyRef);
    const again = () => {
      if (!this.logs.loading() && !this.opened() && !this.asked().range) this.logs.refresh();
    };
    poll(again, LOOK_AGAIN_MS, { destroyRef: screen });
    screen.onDestroy(() => {
      clearTimeout(this.typing);
      this.logs.clear();
    });
  }

  protected search(words: string): void {
    this.words.set(words);
    clearTimeout(this.typing);
    this.typing = setTimeout(() => this.logs.setSearch(words.trim()), PAUSE_MS);
  }

  protected only(problems: boolean): void {
    this.problems.set(problems);
    this.logs.showLevels(problems ? ['error', 'warn'] : ALL_LOG_LEVELS);
  }
}

function rangeOf(start: string | null, end: string | null) {
  if (Number.isNaN(Date.parse(start ?? '')) || Number.isNaN(Date.parse(end ?? '')))
    return undefined;
  return { start: start!, end: end! };
}

function sayTime(at: number): string {
  if (Number.isNaN(at)) return '';
  const then = new Date(at);
  const today = then.toDateString() === new Date().toDateString();
  return then.toLocaleString('en-GB', {
    ...(today ? {} : { day: 'numeric', month: 'short' }),
    hour: '2-digit',
    minute: '2-digit',
    second: today ? '2-digit' : undefined,
  });
}
