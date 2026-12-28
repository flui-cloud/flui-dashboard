import { Component, computed, inject, input, resource } from '@angular/core';
import { FlAlert } from '../../../ui/patterns/alert';
import { CopiesService } from '../data/copies.service';
import { NOT_SEPARATE, mayReachOriginal } from '../data/copy-plan-view';
import { stepsAlone } from '../data/instance-data-view';
import { moment } from '../data/instance-view';
import type { StackDetail } from '../data/stacks.service';
import { InstanceData } from './instance-data';

/** Of a permanent copy that is done: whose data it was made with, and what a person still has to set up. */
@Component({
  selector: 'app-copied-data',
  imports: [FlAlert, InstanceData],
  template: `
    @if (stack().copiedData; as copied) {
      <fl-alert
        [tone]="copied.notAnonymized ? 'error' : 'warning'"
        [title]="
          copied.notAnonymized
            ? 'It was made with real data that is not anonymized'
            : 'It was made with data of ' + copied.from
        "
        data-testid="copied-data"
      >
        <span class="flex flex-col gap-1">
          <span>
            Copied from {{ copied.from }} on {{ on(copied.at) }}. Flui does not follow what became
            of it since.
          </span>
          @if (copied.notAnonymized) {
            <span>Whoever may use this stack may read names and addresses of real people.</span>
          }
          @if (mayReach(copied.reachesOriginal)) {
            <span data-testid="not-separate">{{ notSeparate }}</span>
          }
        </span>
      </fl-alert>
      @if (setUp(); as data) {
        <app-instance-data [data]="data" />
      }
    }
  `,
  host: { class: 'fl-stack empty:hidden' },
})
export class CopiedData {
  private readonly copies = inject(CopiesService);
  readonly stack = input.required<Pick<StackDetail, 'id' | 'projectId' | 'copiedData'>>();

  private readonly made = resource({
    params: () => {
      const { id, projectId, copiedData } = this.stack();
      return copiedData ? { id, projectId } : undefined;
    },
    loader: ({ params }) => this.copies.cloning(params),
  });
  protected readonly setUp = computed(() => {
    const steps = this.made.hasValue() ? this.made.value().steps : [];
    return steps.length ? stepsAlone(steps) : null;
  });
  protected readonly on = moment;
  protected readonly notSeparate = NOT_SEPARATE;
  protected readonly mayReach = mayReachOriginal;
}
