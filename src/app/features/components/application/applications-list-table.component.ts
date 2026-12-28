import { Component, computed, input, output, signal } from '@angular/core';
import { FlTable } from '../../../ui/patterns/table';
import { ApplicationListRowComponent } from './application-list-row.component';
import { ListRow } from './applications-list-rows';

@Component({
  selector: 'app-applications-list-table',
  imports: [FlTable, ApplicationListRowComponent],
  host: { class: 'block' },
  template: `
    <div class="fl-table-wrap" data-testid="apps-table">
      <table flTable density="dense">
        <thead>
          <tr>
            <th scope="col">{{ nameHeader() }}</th>
            <th scope="col">Status</th>
            <th scope="col">Cluster</th>
            <th scope="col">Project</th>
            <th scope="col" class="is-num">Ready</th>
            <th scope="col">Source</th>
            <th scope="col">Usage</th>
            <th scope="col">Backup</th>
            <th scope="col" class="is-num">Released</th>
          </tr>
        </thead>
        <tbody>
          @for (row of rows(); track row.id) {
            <tr
              app-application-list-row
              [row]="row"
              [expanded]="opened().has(row.id)"
              (open)="open.emit($event)"
              (toggled)="toggle($event)"
            ></tr>
            @if (opened().has(row.id)) {
              @for (child of row.children; track child.id) {
                <tr
                  app-application-list-row
                  [row]="child"
                  [nested]="true"
                  (open)="open.emit($event)"
                ></tr>
              }
            }
          }
        </tbody>
      </table>
    </div>
  `,
})
export class ApplicationsListTableComponent {
  readonly nameHeader = input('Application');
  readonly rows = input.required<ListRow[]>();
  /** What is searched for: a stack opens by itself when one of its components is the match. */
  readonly search = input('');
  readonly open = output<string>();

  private readonly chosen = signal<ReadonlyMap<string, boolean>>(new Map());

  protected readonly opened = computed(() => {
    const term = this.search().trim().toLowerCase();
    const chosen = this.chosen();
    return new Set(
      this.rows()
        .filter(
          (row) =>
            chosen.get(row.id) ??
            (!!term && row.children.some((child) => child.searchText.includes(term))),
        )
        .map((row) => row.id),
    );
  });

  protected toggle(id: string): void {
    const open = this.opened().has(id);
    this.chosen.update((chosen) => new Map(chosen).set(id, !open));
  }
}
