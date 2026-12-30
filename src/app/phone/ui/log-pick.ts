import {
  Component,
  OnInit,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { LogSourceCountDto } from '../../core/api/model/logSourceCountDto';
import { LogRange, sourceGroups, sourceKey } from '../../features/model/log.models';
import { LogBook } from '../../features/service/log-book';
import { SIGN_IN_RANGES } from '../../features/service/sign-ins';
import { PhoneSheet } from './sheet';

/** From when, and whose lines. Nothing changes until Show is touched. */
@Component({
  selector: 'app-log-pick',
  imports: [PhoneSheet],
  template: `
    <app-sheet title="Show" (closed)="closed.emit()">
      <div class="fa-pills" role="group" aria-label="From when">
        @for (one of ranges; track one.value) {
          <button
            type="button"
            class="fa-chip"
            [attr.aria-pressed]="range() === one.value"
            (click)="range.set(one.value)"
            [attr.data-testid]="'range-' + one.value"
          >
            {{ one.label }}
          </button>
        }
      </div>
      @if (whose()) {
        @for (group of groups(); track group.label; let first = $first) {
          <h3 class="fa-ticks__name">
            {{ group.label }}
            @if (first && total() > 1) {
              <button type="button" class="fa-ticks__all" (click)="all()" data-testid="tick-all">
                {{ picked().size ? 'Untick all' : 'Tick all' }}
              </button>
            }
          </h3>
          <ul class="fa-list">
            @for (source of group.all; track key(source)) {
              <li>
                <label class="fa-tick">
                  <input
                    type="checkbox"
                    [checked]="picked().has(key(source))"
                    (change)="toggle(key(source))"
                    data-testid="source"
                  />
                  <span class="fa-line__text"
                    ><span class="fa-line__name">{{ source.name }}</span></span
                  >
                  <span class="fa-tick__note">{{ wrong(source) }}</span>
                </label>
              </li>
            }
          </ul>
        }
      }
      <div class="fa-line">
        <span class="fa-line__text">Problems and changes</span>
        <button
          type="button"
          role="switch"
          class="fa-switch"
          aria-label="Problems and changes"
          [attr.aria-checked]="events()"
          (click)="events.set(!events())"
          data-testid="events"
        ></button>
      </div>
      <button
        sheetFoot
        type="button"
        class="fa-btn"
        [disabled]="whose() && total() > 0 && !picked().size"
        (click)="show()"
        data-testid="show"
      >
        Show
      </button>
    </app-sheet>
  `,
})
export class PhoneLogPick implements OnInit {
  private readonly book = inject(LogBook);

  /** With whose lines to choose from; an application's page has only its own. */
  readonly whose = input(true);
  readonly closed = output<void>();

  protected readonly ranges = SIGN_IN_RANGES;
  protected readonly key = sourceKey;
  protected readonly range = signal<LogRange | null>('1h');
  protected readonly events = signal(true);
  protected readonly picked = signal<ReadonlySet<string>>(new Set());

  /** As they were when the sheet opened, or when they came: a row must not move under a finger. */
  private readonly sources = signal<readonly LogSourceCountDto[]>([]);
  protected readonly total = computed(() => this.sources().length);
  protected readonly groups = computed(() =>
    sourceGroups(this.sources()).map((g) => ({ label: g.label, all: [...g.items, ...g.quiet] })),
  );

  constructor() {
    effect(() => {
      const come = this.book.sources();
      untracked(() => {
        if (this.total() || !come.length) return;
        this.sources.set(come);
        this.picked.set(this.book.picks() ?? new Set(come.map(sourceKey)));
      });
    });
  }

  ngOnInit(): void {
    this.range.set(this.book.span() ? null : this.book.range());
    this.events.set(this.book.withEvents());
  }

  protected toggle(key: string): void {
    const now = new Set(this.picked());
    if (!now.delete(key)) now.add(key);
    this.picked.set(now);
  }

  protected all(): void {
    this.picked.set(this.picked().size ? new Set() : new Set(this.sources().map(sourceKey)));
  }

  protected wrong({ errors, warnings }: LogSourceCountDto): string {
    if (errors) return counted(errors, 'error');
    return warnings ? counted(warnings, 'warning') : '';
  }

  private whoseLines(): ReadonlySet<string> | null {
    if (!this.whose()) return null;
    if (!this.total()) return this.book.picks();
    const everyone = this.sources().every((source) => this.picked().has(sourceKey(source)));
    return everyone ? null : this.picked();
  }

  protected show(): void {
    this.book.withEvents.set(this.events());
    this.book.choose({ range: this.range(), picks: this.whoseLines() });
    this.closed.emit();
  }
}

const counted = (n: number, one: string) =>
  `${n.toLocaleString('en-GB')} ${n === 1 ? one : one + 's'}`;
