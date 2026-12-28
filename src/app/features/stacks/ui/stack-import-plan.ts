import { Component, inject } from '@angular/core';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlField } from '../../../ui/patterns/field';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlStatus } from '../../../ui/primitives/status';
import { StackImportStore } from '../data/stack-import.store';
import { Notes } from './notes';
import { Said } from './said';

/** What the file holds, one line each, with the value or the choice each line waits for. */
@Component({
  selector: 'app-stack-import-plan',
  imports: [FlAlert, FlField, FlPanel, FlStatus, Notes, Said],
  template: `
    @if (store.variablesHidden()) {
      <fl-alert title="Mask mode is on">
        Names of variables are hidden, so their values cannot be filled in. Turn it off to do it.
      </fl-alert>
    }
    <fl-panel [title]="store.outcome()!.name" [count]="store.rows().length" [flush]="true">
      <ul class="divide-y divide-fl-border-subtle">
        @for (row of store.rows(); track row.name) {
          <li class="flex flex-col gap-2 px-4 py-3" data-testid="import-component">
            <div class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <span class="min-w-0">
                <span class="font-medium">{{ row.name }}</span>
                <span class="ml-2 text-fl-caption text-fl-ink-muted">{{ row.source }}</span>
              </span>
              <fl-status [tone]="row.tone" [label]="row.label" />
            </div>
            @if (row.message) {
              <app-said class="text-fl-body-sm" [text]="row.message" />
            }
            @if (row.variables.length && !store.variablesHidden()) {
              <div class="grid gap-3 md:grid-cols-2">
                @for (variable of row.variables; track variable) {
                  <fl-field [label]="variable" [for]="'value-' + row.name + '-' + variable">
                    <div class="fl-input">
                      <input
                        type="password"
                        autocomplete="new-password"
                        [id]="'value-' + row.name + '-' + variable"
                        [value]="store.valueOf(row.name, variable)"
                        [disabled]="!!store.doing()"
                        (input)="store.setValue(row.name, variable, textOf($event))"
                      />
                    </div>
                  </fl-field>
                }
              </div>
            }
          </li>
        }
      </ul>
    </fl-panel>

    @if (store.sharedRows().length) {
      <fl-panel title="Shared, not part of the stack" [flush]="true">
        <ul class="divide-y divide-fl-border-subtle">
          @for (row of store.sharedRows(); track row.name) {
            <li class="flex flex-col gap-2 px-4 py-3" data-testid="import-shared">
              <div class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <span class="font-medium">{{ row.name }}</span>
                <fl-status
                  [tone]="row.found ? 'success' : 'error'"
                  [label]="row.found ? 'Found' : 'To choose'"
                />
              </div>
              @if (row.message) {
                <app-said class="text-fl-body-sm" [text]="row.message" />
              }
              @if (!row.found || store.chosenFor(row.name)) {
                <span class="fl-select-wrap max-w-sm">
                  <select
                    class="fl-select"
                    [attr.aria-label]="'Application for ' + row.name"
                    [disabled]="!!store.doing()"
                    (change)="store.choose(row.name, textOf($event))"
                  >
                    <option value="" [selected]="!store.chosenFor(row.name)">
                      Choose an application
                    </option>
                    @for (app of store.applications(); track app.id) {
                      <option [value]="app.id" [selected]="app.id === store.chosenFor(row.name)">
                        {{ app.name }}
                      </option>
                    }
                  </select>
                </span>
              }
            </li>
          }
        </ul>
      </fl-panel>
    }
    <app-notes label="Notes on this file" [notes]="store.outcome()!.notes" />
  `,
  host: { class: 'fl-stack' },
})
export class StackImportPlan {
  protected readonly store = inject(StackImportStore);

  protected textOf(event: Event): string {
    return (event.target as HTMLInputElement | HTMLSelectElement).value;
  }
}
