import { Component, computed, inject, input, output } from '@angular/core';
import { formatBytes } from '../../../shared/utils/metric-format';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlDetails } from '../../../ui/patterns/details';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlButton } from '../../../ui/primitives/button';
import { FlStatus } from '../../../ui/primitives/status';
import { dataNotes } from '../data/copy-notes';
import type { Origin } from '../data/data-origin';
import {
  DataKey,
  DataKeyUse,
  DataSource,
  INSTEAD,
  KEY_USES,
  RealDataPlan,
  dataRows,
  neverCopied,
  usesFor,
} from '../data/real-data';
import { RealDataDraft } from '../data/real-data-draft';
import { Notes } from './notes';
import { NotesGroup } from './notes-group';
import { RealDataOrigin } from './real-data-origin';
import { Said } from './said';

type Row = ReturnType<typeof dataRows>[number];

/** What of the original would be copied and what starts empty, what becomes of it, and what to do with its keys. */
@Component({
  selector: 'app-real-data-plan',
  imports: [
    FlAlert,
    FlButton,
    FlPanel,
    FlStatus,
    RealDataOrigin,
    Notes,
    NotesGroup,
    Said,
    FlDetails,
  ],
  template: `
    <fl-panel title="Data of the original" [flush]="true">
      <ul class="divide-y divide-fl-border-subtle text-fl-body">
        @for (row of rows(); track row.choice.component) {
          <li
            class="flex flex-wrap items-start justify-between gap-x-6 gap-y-2 px-4 py-2.5"
            data-testid="real-database"
          >
            <span class="flex min-w-0 flex-1 basis-64 flex-col gap-0.5">
              <span class="flex flex-wrap items-baseline gap-x-3">
                <span class="font-medium">{{ row.choice.component }}</span>
                <span class="text-fl-ink-muted">{{ facts(row) }}</span>
              </span>
              @if (row.moment; as moment) {
                <span class="text-fl-body-sm" data-testid="data-moment-of">{{ moment }}</span>
              }
              @if (row.database; as database) {
                @if (database.anonymizedBy.length) {
                  <span class="text-fl-body-sm"
                    >Declared as anonymizing: {{ database.anonymizedBy.join(', ') }}</span
                  >
                } @else {
                  <fl-status tone="warning" label="No step anonymizes it" />
                }
                <span class="text-fl-body-sm text-fl-ink-muted">{{ room(database) }}</span>
              }
            </span>
            @if (row.sources.length > 1) {
              <span class="fl-select-wrap w-52">
                <select
                  class="fl-select"
                  [attr.aria-label]="'Data of ' + row.choice.component"
                  [disabled]="disabled()"
                  (change)="choose(row.choice.component, $any($event.target).value)"
                  data-testid="data-choice"
                >
                  @for (option of row.sources; track option.source) {
                    <option [value]="option.source" [selected]="option.source === row.source">
                      {{ option.label }}
                    </option>
                  }
                </select>
              </span>
            } @else {
              <span class="text-fl-ink-muted">{{ row.sources[0]?.label }}</span>
            }
            @if (row.source === 'backup' && (row.choice.backups.length || row.database?.backup)) {
              <app-real-data-origin
                [choice]="row.choice"
                [filled]="row.database?.backup"
                [disabled]="disabled()"
                (chosen)="fill(row.choice.component, $event)"
              />
            }
            @if (row.notStopped; as why) {
              <div class="w-full text-fl-body-sm" data-testid="not-stopped">
                Not copied: the original cannot be stopped
                <fl-details [about]="'on ' + row.choice.component" [items]="[why]" />
              </div>
            }
            @if (row.noBackup.length) {
              <fl-details
                class="w-full"
                label="Why no backup"
                [about]="row.choice.component"
                [items]="row.noBackup"
                data-testid="no-backup"
              />
            }
            @if (row.refused.length) {
              <fl-alert
                class="w-full"
                tone="error"
                title="It cannot be copied this way"
                data-testid="data-refused"
              >
                @for (refused of row.refused; track $index) {
                  <app-said [text]="refused.reason" />
                }
                <ng-container alertActions>
                  @for (option of row.sources; track option.source) {
                    @if (option.source !== row.source) {
                      <button
                        flButton
                        size="sm"
                        type="button"
                        [disabled]="disabled()"
                        (click)="choose(row.choice.component, option.source)"
                        [attr.data-testid]="'instead-' + option.source"
                      >
                        {{ instead[option.source] }}
                      </button>
                    }
                  }
                </ng-container>
              </fl-alert>
            }
          </li>
        }
        @if (others().length) {
          <li class="px-4 py-2.5 text-fl-ink-muted" data-testid="never-copied">
            Never copied: {{ others().join(', ') }}
          </li>
        }
      </ul>
      @if (notes().closed.length) {
        <app-notes
          class="border-t border-fl-border-subtle px-4 py-2"
          label="About this data"
          [notes]="notes().closed"
          data-testid="real-notes"
        />
      }
    </fl-panel>
    <app-notes-group
      [notes]="notes()"
      before="before you copy this data"
      data-testid="data-dangers"
    />
    @if (plan().dataKeys.length) {
      <fl-panel title="Keys that read some of this data" [flush]="true">
        <div class="divide-y divide-fl-border-subtle">
          @for (key of plan().dataKeys; track key.component + key.name; let at = $index) {
            <fieldset class="px-4 py-3" data-testid="data-key">
              <legend class="float-left mb-2 w-full text-fl-body">
                {{ key.component }}: <span class="fl-mono break-all">{{ key.name }}</span>
                @if (!key.known) {
                  <span class="text-fl-body-sm text-fl-ink-muted"> (by its name)</span>
                }
              </legend>
              <div class="clear-both flex flex-col gap-2">
                @for (use of usesFor(key, there()); track use) {
                  <label class="fl-radiocard">
                    <input
                      type="radio"
                      [name]="'data-key-' + at"
                      [value]="use"
                      [checked]="use === key.use"
                      [disabled]="disabled()"
                      (change)="pick(key, use)"
                    />
                    <span class="fl-radiocard__text"
                      ><span class="fl-radiocard__title">{{ words[use].title }}</span
                      ><span class="fl-radiocard__desc">{{ words[use].what }}</span></span
                    >
                  </label>
                }
              </div>
            </fieldset>
          }
        </div>
      </fl-panel>
    }
  `,
  host: { class: 'fl-stack' },
})
export class RealDataPlanView {
  private readonly draft = inject(RealDataDraft);
  readonly plan = input.required<RealDataPlan>();
  /** The copy is there already, with its own keys. */
  readonly there = input(false);
  /** A stack of its own once it runs, unlike a temporary instance. */
  readonly permanent = input(false);
  /** Where nothing else on the page says it. An API from before it was told leaves it out. */
  readonly reachesOriginal = input<boolean | null | undefined>(false);
  readonly disabled = input(false);
  readonly changed = output<void>();

  protected readonly rows = computed(() => dataRows(this.plan()));
  protected readonly notes = computed(() =>
    dataNotes(this.plan(), {
      permanent: this.permanent(),
      reachesOriginal: this.reachesOriginal(),
      stops: this.draft.stops(this.plan()),
      there: this.there(),
    }),
  );
  protected readonly others = computed(() => neverCopied(this.plan()));
  protected readonly words = KEY_USES;
  protected readonly instead = INSTEAD;
  protected readonly usesFor = usesFor;

  protected facts({ choice, database }: Row): string {
    const engine = choice.onlyStopped ? 'Files Flui does not recognise' : choice.engine;
    if (!database) return engine;
    return [
      [engine, database.version].filter(Boolean).join(' '),
      ...(database.tables ? [`${database.tables} tables`] : []),
      ...(this.isUnknown(database) ? [] : [formatBytes(database.bytes)]),
    ].join(', ');
  }

  protected room(database: RealDataPlan['databases'][number]): string {
    const volume = formatBytes(database.roomBytes);
    return this.isUnknown(database)
      ? `Size not known, volume of ${volume}`
      : `Volume: needs ${formatBytes(database.neededBytes)} of ${volume}`;
  }

  /** A backup does not always say how much it holds. */
  protected isUnknown({ name, bytes }: RealDataPlan['databases'][number]): boolean {
    return !bytes && !!this.plan().uncheckedBackups.includes(name);
  }

  protected choose(component: string, source: DataSource): void {
    if (source === 'backup') return this.fill(component, { from: 'backup' });
    if (source === 'fresh') return this.fill(component, { from: 'backup', fresh: true });
    this.draft.choose({ component, use: source });
    this.changed.emit();
  }

  protected fill(component: string, origin: Origin): void {
    this.draft.choose({ component, use: 'copy', ...origin });
    this.changed.emit();
  }

  protected pick(key: DataKey, use: DataKeyUse): void {
    this.draft.setUse(this.plan(), key, use);
    this.changed.emit();
  }
}
