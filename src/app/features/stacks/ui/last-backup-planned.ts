import { Component, computed, input } from '@angular/core';
import { FlDetails } from '../../../ui/patterns/details';
import type { PlannedLastBackup } from '../data/copies.service';
import { moment } from '../data/instance-view';

/** What a last backup would keep, where and until when, and what goes all the same. */
@Component({
  selector: 'app-last-backup-planned',
  imports: [FlDetails],
  template: `
    @let what = plan();
    <div class="flex flex-col gap-1.5 text-fl-body-sm" data-testid="last-backup-plan">
      <p>Kept until {{ until() }}, under Backups.</p>
      <ul class="flex list-disc flex-col gap-0.5 pl-4 [overflow-wrap:anywhere]">
        @for (database of what.databases; track database.name) {
          <li>{{ database.name }}, in {{ database.destination }}</li>
        }
      </ul>
      <fl-details
        label="Lost all the same"
        about="with a last backup"
        [items]="what.notKept"
        data-testid="last-backup-not-kept"
      />
    </div>
  `,
})
export class LastBackupPlanned {
  readonly plan = input.required<PlannedLastBackup>();
  protected readonly until = computed(() => moment(this.plan().keptUntil));
}
