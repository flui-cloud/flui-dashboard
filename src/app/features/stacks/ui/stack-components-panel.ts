import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlEmptyState } from '../../../ui/patterns/states';
import { FlTable } from '../../../ui/patterns/table';
import { FlStatus } from '../../../ui/primitives/status';
import type { ComponentView } from '../data/stack-view';

@Component({
  selector: 'app-stack-components-panel',
  imports: [FlPanel, FlTable, FlStatus, FlEmptyState, RouterLink],
  template: `
    <fl-panel title="Components" [count]="components().length" [flush]="true">
      @if (components().length === 0) {
        <fl-empty-state
          [compact]="true"
          title="No components to show"
          body="Its applications were deleted or moved, or you may not see them."
        />
      } @else {
        <div class="fl-table-wrap">
          <table flTable class="fl-table--cards" role="table">
            <thead role="rowgroup">
              <tr role="row">
                <th scope="col" role="columnheader">Component</th>
                <th scope="col" role="columnheader">Application</th>
                <th scope="col" role="columnheader">Type</th>
                <th scope="col" role="columnheader">Status</th>
              </tr>
            </thead>
            <tbody role="rowgroup">
              @for (c of components(); track c.name) {
                <tr role="row" data-testid="stack-component">
                  <th scope="row" role="rowheader">{{ c.name }}</th>
                  <td role="cell" data-label="Application" class="whitespace-normal">
                    <a
                      class="fl-link"
                      [routerLink]="c.open.commands"
                      [queryParams]="c.open.query"
                      >{{ c.open.label }}</a
                    >
                    @if (c.applications.length) {
                      <div class="flex flex-wrap gap-x-3 gap-y-1 text-fl-ink-muted">
                        @for (a of c.applications; track a.commands[1]) {
                          <a
                            class="hover:text-fl-accent"
                            [routerLink]="a.commands"
                            [queryParams]="a.query"
                            [title]="a.status.label"
                            >{{ a.label }}</a
                          >
                        }
                      </div>
                    }
                  </td>
                  <td role="cell" data-label="Type">{{ c.kind }}</td>
                  <td role="cell" data-label="Status">
                    <fl-status [tone]="c.status.tone" [label]="c.status.label" />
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
export class StackComponentsPanel {
  readonly components = input.required<readonly ComponentView[]>();
}
