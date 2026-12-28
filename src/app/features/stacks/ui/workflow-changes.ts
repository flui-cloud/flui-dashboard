import { Component, input } from '@angular/core';
import { FlDetails } from '../../../ui/patterns/details';
import { FlPanel } from '../../../ui/patterns/panel';
import type { PreviewsPlan } from '../data/previews.service';

/** The files Flui would add to the repositories or take out of them. */
@Component({
  selector: 'app-workflow-changes',
  imports: [FlDetails, FlPanel],
  template: `
    <fl-panel [title]="title()" [count]="changes().length" [flush]="true">
      <ul class="divide-y divide-fl-border-subtle text-fl-body">
        @for (change of changes(); track change.component) {
          <li class="flex flex-col px-4 py-2.5" data-testid="workflow-change">
            <span>
              <span class="font-medium">{{ change.component }}</span>
              <span class="ml-2 text-fl-body-sm break-words text-fl-ink-muted">{{
                change.repository
              }}</span>
            </span>
            <span class="text-fl-body-sm" data-testid="workflow-file">
              <span class="fl-mono break-all">{{ change.path }}</span> on {{ change.branch
              }}{{ secrets(change.secrets.length) }}
            </span>
            <fl-details
              label="Secrets"
              [about]="'of ' + change.component"
              [items]="change.secrets"
            />
            @if (change.workflowYaml) {
              <fl-details label="Content" [about]="'of the file for ' + change.component">
                <pre
                  class="fl-mono mt-2 max-h-96 overflow-auto rounded border border-fl-border-subtle p-3 text-fl-caption"
                  tabindex="0"
                  >{{ change.workflowYaml }}</pre>
              </fl-details>
            }
          </li>
        }
      </ul>
    </fl-panel>
  `,
})
export class WorkflowChanges {
  readonly title = input.required<string>();
  readonly changes = input.required<PreviewsPlan['adds']>();

  protected secrets(count: number): string {
    if (!count) return '';
    return count === 1 ? ', 1 secret' : `, ${count} secrets`;
  }
}
