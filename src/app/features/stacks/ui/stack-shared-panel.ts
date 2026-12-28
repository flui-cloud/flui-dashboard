import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlEmptyState } from '../../../ui/patterns/states';
import { FlTable } from '../../../ui/patterns/table';
import type { SharedView } from '../data/stack-view';

@Component({
  selector: 'app-stack-shared-panel',
  imports: [FlPanel, FlTable, FlEmptyState, RouterLink],
  template: `
    <fl-panel title="Shared dependencies" [count]="shared().length" [flush]="true">
      @if (shared().length === 0) {
        <fl-empty-state
          [compact]="true"
          title="No shared dependencies"
          body="Something the stack uses and does not own, such as a common database, goes here."
        />
      } @else {
        <div class="fl-table-wrap">
          <table flTable>
            <thead>
              <tr>
                <th scope="col">Name</th>
                <th scope="col">What it is</th>
              </tr>
            </thead>
            <tbody>
              @for (d of shared(); track d.name) {
                <tr data-testid="stack-shared">
                  <th scope="row">{{ d.name }}</th>
                  <td class="whitespace-normal">
                    @if (d.open; as open) {
                      <a class="fl-link" [routerLink]="open.commands" [queryParams]="open.query">{{
                        open.label
                      }}</a>
                    } @else {
                      <span class="text-fl-ink-muted">{{ d.text }}</span>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
    </fl-panel>
  `,
})
export class StackSharedPanel {
  readonly shared = input.required<readonly SharedView[]>();
}
