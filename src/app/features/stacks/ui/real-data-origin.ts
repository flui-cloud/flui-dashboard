import { Component, computed, input, output } from '@angular/core';
import { formatBytes } from '../../../shared/utils/metric-format';
import { FlField } from '../../../ui/patterns/field';
import {
  FilledFrom,
  Origin,
  OriginChoice,
  backupBefore,
  exactly,
  localTime,
} from '../data/data-origin';

/** Which backup a component is filled from, or the moment its data is brought to. */
@Component({
  selector: 'app-real-data-origin',
  imports: [FlField],
  template: `
    <fl-field label="Backup" [for]="'backup-' + choice().component">
      <span class="fl-select-wrap">
        <select
          class="fl-select"
          [id]="'backup-' + choice().component"
          [disabled]="disabled()"
          (change)="chosen.emit({ from: 'backup', artifactId: $any($event.target).value })"
          data-testid="data-backup"
        >
          @for (backup of backups(); track backup.artifactId) {
            <option [value]="backup.artifactId" [selected]="backup.artifactId === current()">
              {{ backup.label }}
            </option>
          }
        </select>
      </span>
    </fl-field>
    @if (choice().moments) {
      <fl-field
        label="Moment"
        [for]="'moment-' + choice().component"
        hint="Your time. Flui starts from the last backup before it. Empty: as the backup is."
      >
        <span class="fl-input">
          <input
            type="datetime-local"
            step="1"
            [id]="'moment-' + choice().component"
            [max]="now"
            [disabled]="disabled()"
            [value]="moment()"
            (blur)="bringTo($any($event.target).value)"
            (keydown.enter)="bringTo($any($event.target).value)"
            data-testid="data-moment"
          />
        </span>
      </fl-field>
    }
  `,
  host: { class: 'grid w-full items-start gap-3 md:grid-cols-2' },
})
export class RealDataOrigin {
  readonly choice = input.required<OriginChoice>();
  readonly filled = input<FilledFrom | null>();
  readonly disabled = input(false);
  readonly chosen = output<Origin>();

  protected readonly now = localTime(new Date().toISOString());
  protected readonly current = computed(
    () => this.choice().artifactId ?? this.filled()?.artifactId ?? '',
  );
  /** The one it is filled from may be older than those the API lists. */
  protected readonly backups = computed(() => {
    const { backups } = this.choice();
    const filled = this.filled();
    const isListed = backups.some((b) => b.artifactId === this.current());
    return [...backups, ...(filled && !isListed ? [{ ...filled, storedBytes: null }] : [])].map(
      ({ artifactId, takenAt, storedBytes }) => ({
        artifactId,
        label: [exactly(takenAt), ...(storedBytes === null ? [] : [formatBytes(storedBytes)])].join(
          ', ',
        ),
      }),
    );
  });
  protected readonly moment = computed(() => localTime(this.choice().at));

  /** Compared as moments: a browser leaves out the seconds of a full minute. */
  protected bringTo(typed: string): void {
    const at = typed ? new Date(typed).toISOString() : undefined;
    if (localTime(at) === this.moment()) return;
    const artifactId = at ? backupBefore(this.choice().backups, at)?.artifactId : this.current();
    this.chosen.emit({
      from: 'backup',
      ...(artifactId ? { artifactId } : {}),
      ...(at ? { at } : {}),
    });
  }
}
