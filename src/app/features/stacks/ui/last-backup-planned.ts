import { Component, computed, input } from '@angular/core';
import type { PlannedLastBackup } from '../data/copies.service';
import { moment } from '../data/instance-view';

/** What a last backup would keep, where and until when, and what goes all the same. */
@Component({
  selector: 'app-last-backup-planned',
  template: `
    @let what = plan();
    <div class="flex flex-col gap-1.5 text-fl-body-sm" data-testid="last-backup-plan">
      <p>
        Kept 30 days, then deleted: until {{ until() }}. You find it under Backups, among the jobs.
      </p>
      <ul class="flex list-disc flex-col gap-0.5 pl-4 [overflow-wrap:anywhere]">
        @for (database of what.databases; track database.name) {
          <li>{{ database.name }}, in {{ database.destination }}</li>
        }
      </ul>
      @if (what.notKept.length) {
        <p class="font-medium">Not kept</p>
        <ul class="flex list-disc flex-col gap-0.5 pl-4 [overflow-wrap:anywhere]">
          @for (lost of what.notKept; track $index) {
            <li>{{ lost }}</li>
          }
        </ul>
      }
    </div>
  `,
})
export class LastBackupPlanned {
  readonly plan = input.required<PlannedLastBackup>();
  protected readonly until = computed(() => moment(this.plan().keptUntil));
}
