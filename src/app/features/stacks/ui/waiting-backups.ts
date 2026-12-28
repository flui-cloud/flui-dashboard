import { Component, computed, input } from '@angular/core';
import { formatRelativeTime } from '../../model/backup-activity';
import type { InstanceDetail } from '../data/copies.service';
import { exactly } from '../data/data-origin';

/** An instance that stopped goes on with the new backups of its request, however old they are by now. */
@Component({
  selector: 'app-waiting-backups',
  template: `
    @for (backup of said(); track backup.artifactId) {
      <span class="mt-1 block" data-testid="waiting-backup">{{ backup.text }}</span>
    }
  `,
  host: { class: 'block empty:hidden' },
})
export class WaitingBackups {
  /** Left out by an API from before they were told. */
  readonly backups = input.required<InstanceDetail['newBackups'] | undefined>();
  readonly doing = input.required<string>();

  protected readonly said = computed(() =>
    (this.backups() ?? []).map(({ component, artifactId, takenAt }) => ({
      artifactId,
      text: `${this.doing()} loads the backup of ${component} taken on ${exactly(takenAt)} (${formatRelativeTime(takenAt)}), for the earlier request. It takes no newer one.`,
    })),
  );
}
