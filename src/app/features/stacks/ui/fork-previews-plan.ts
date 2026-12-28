import { Component, computed, input } from '@angular/core';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlPanel } from '../../../ui/patterns/panel';
import type { ForksPlan } from '../data/previews.service';
import { WorkflowChanges } from './workflow-changes';

const NOTHING_FOUND =
  'No application but temporary instances, and no key for domains. Flui looks for nothing else there.';

/** What an administrator reads before deciding: nothing of it is folded, nor said louder than the rest. */
@Component({
  selector: 'app-fork-previews-plan',
  imports: [FlAlert, FlPanel, WorkflowChanges],
  template: `
    @if (plan().blocked.length) {
      <fl-alert tone="error" title="It cannot be allowed like this" data-testid="forks-blocked">
        <ul class="flex list-disc flex-col gap-1 pl-4">
          @for (blocked of plan().blocked; track $index) {
            <li>{{ blocked.message }}</li>
          }
        </ul>
      </fl-alert>
    }
    @for (part of parts(); track part.id) {
      <fl-panel [title]="part.title">
        <ul
          class="flex max-w-3xl list-disc flex-col gap-2 pl-4 text-fl-body"
          [attr.data-testid]="'forks-' + part.id"
        >
          @for (line of part.lines; track $index) {
            <li class="break-words">{{ line }}</li>
          }
        </ul>
      </fl-panel>
    }
    @if (plan().adds.length) {
      <app-workflow-changes title="Added to the repositories" [changes]="plan().adds" />
    }
  `,
  host: { class: 'fl-stack' },
})
export class ForkPreviewsPlan {
  readonly plan = input.required<ForksPlan>();

  protected readonly parts = computed(() => {
    const { clusterName, protects, doesNotProtect, found } = this.plan();
    return [
      { id: 'protects', title: 'What Flui sees to', lines: protects },
      { id: 'exposes', title: 'What it does not protect you from', lines: doesNotProtect },
      {
        id: 'found',
        title: `Found on ${clusterName ?? 'that cluster'}`,
        lines: found.length ? found : [clusterName ? NOTHING_FOUND : 'Flui could not look at it.'],
      },
    ];
  });
}
