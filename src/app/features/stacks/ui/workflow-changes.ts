import { Component, input } from '@angular/core';
import { FlPanel } from '../../../ui/patterns/panel';
import type { PreviewsPlan } from '../data/previews.service';

/** The files Flui would add to the repositories or take out of them. */
@Component({
  selector: 'app-workflow-changes',
  imports: [FlPanel],
  template: `
    <fl-panel [title]="title()" [count]="changes().length" [flush]="true">
      <ul class="divide-y divide-fl-border-subtle text-fl-body">
        @for (change of changes(); track change.component) {
          <li class="flex flex-col gap-1 px-4 py-2.5" data-testid="workflow-change">
            <span class="font-medium">{{ change.component }}</span>
            <span class="break-words"
              ><span class="fl-mono break-all">{{ change.path }}</span> {{ where() }}
              {{ change.repository }}, branch {{ change.branch }}</span
            >
            @if (change.secrets.length) {
              <span class="text-fl-body-sm break-words text-fl-ink-muted"
                >Repository secrets: {{ change.secrets.join(', ') }}</span
              >
            }
            @if (change.workflowYaml) {
              <details>
                <summary class="cursor-pointer text-fl-body-sm">Show the whole file</summary>
                <pre
                  class="fl-mono mt-2 max-h-96 overflow-auto rounded border border-fl-border-subtle p-3 text-fl-caption"
                  tabindex="0"
                  >{{ change.workflowYaml }}</pre>
              </details>
            }
          </li>
        }
      </ul>
    </fl-panel>
  `,
})
export class WorkflowChanges {
  readonly title = input.required<string>();
  readonly where = input('in');
  readonly changes = input.required<PreviewsPlan['adds']>();
}
