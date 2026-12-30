import { Component, computed, inject, signal } from '@angular/core';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlTable } from '../../../ui/patterns/table';
import { FlButton } from '../../../ui/primitives/button';
import { FlSpinner } from '../../../ui/primitives/spinner';
import { StackEditorStore } from '../data/stack-editor.store';

@Component({
  selector: 'app-stack-components-editor',
  imports: [FlPanel, FlTable, FlButton, FlSpinner],
  template: `
    <fl-panel title="Components" [count]="store.components().length" [flush]="true">
      <div class="fl-table-wrap">
        <table flTable>
          <thead>
            <tr>
              <th scope="col">Application</th>
              <th scope="col">Name in the stack</th>
              <th scope="col" class="is-fit"><span class="fl-sr">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            @for (c of store.components(); track c.applicationId; let i = $index) {
              <tr data-testid="draft-component">
                <td class="whitespace-normal">
                  <div class="font-medium">{{ c.title }}</div>
                  @if (c.reasons[0] || c.detail) {
                    <div
                      class="text-fl-caption text-fl-ink-muted"
                      [title]="
                        c.reasons.join(
                          '
'
                        )
                      "
                    >
                      {{ c.reasons[0] || c.detail }}
                    </div>
                  }
                </td>
                <td>
                  <div
                    class="fl-field"
                    [class.is-invalid]="!!store.problems().get(c.applicationId)"
                  >
                    <label class="fl-sr" [for]="'component-name-' + i">Name of {{ c.title }}</label>
                    <div class="fl-input">
                      <input
                        autocomplete="off"
                        spellcheck="false"
                        maxlength="40"
                        [id]="'component-name-' + i"
                        [value]="c.name"
                        (change)="rename(c.applicationId, $event)"
                      />
                    </div>
                    @if (store.problems().get(c.applicationId); as problem) {
                      <span class="fl-field__error whitespace-normal" role="alert">{{
                        problem
                      }}</span>
                    }
                  </div>
                </td>
                <td class="is-fit is-num">
                  <button
                    flButton="ghost"
                    size="sm"
                    type="button"
                    [attr.aria-label]="'Take ' + c.title + ' out of the stack'"
                    (click)="store.remove(c.applicationId)"
                  >
                    Take out
                  </button>
                </td>
              </tr>
            } @empty {
              <tr>
                <td colspan="3" class="text-fl-ink-muted">A stack needs at least one component.</td>
              </tr>
            }
            @for (p of store.proposedComponents(); track p.applicationId) {
              <tr data-testid="proposed-component">
                <td class="whitespace-normal">
                  <div>{{ p.title }}</div>
                  <div
                    class="text-fl-caption text-fl-ink-muted"
                    [title]="
                      p.reasons.join(
                        '
'
                      )
                    "
                  >
                    {{ p.reasons[0] }}
                  </div>
                </td>
                <td class="text-fl-ink-muted">Suggested</td>
                <td class="is-fit is-num">
                  @if (p.readOnly) {
                    <span class="text-fl-ink-muted">You can only view it</span>
                  } @else {
                    <button
                      flButton
                      size="sm"
                      type="button"
                      [attr.aria-label]="'Add ' + p.title"
                      (click)="store.add(p)"
                    >
                      Add
                    </button>
                  }
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
      <div class="flex flex-wrap items-center gap-3 border-t border-fl-border-subtle px-4 py-3">
        @if (store.others().length) {
          <span class="fl-select-wrap">
            <select
              class="fl-select fl-select--sm"
              aria-label="Another application of this project"
              (change)="pick($event)"
            >
              <option value="" [selected]="!picked()">Another application…</option>
              @for (o of store.others(); track o.applicationId) {
                <option [value]="o.applicationId" [selected]="picked() === o.applicationId">
                  {{ o.title }}
                </option>
              }
            </select>
          </span>
          <button
            flButton
            size="sm"
            type="button"
            [disabled]="!chosen()"
            (click)="addPicked()"
            data-testid="add-component"
          >
            Add
          </button>
        } @else {
          <span class="text-fl-caption text-fl-ink-muted">
            No other application of this project and cluster is free to add.
          </span>
        }
        @if (store.suggestions() === 'loading') {
          <fl-spinner label="Looking for linked applications" />
        } @else if (store.suggestions() === 'error') {
          <span class="text-fl-caption text-fl-ink-muted" role="status">
            Some suggestions could not be loaded. You can still add applications yourself.
          </span>
        }
      </div>
    </fl-panel>
  `,
})
export class StackComponentsEditor {
  protected readonly store = inject(StackEditorStore);
  protected readonly picked = signal('');
  protected readonly chosen = computed(() =>
    this.store.others().find((o) => o.applicationId === this.picked()),
  );

  protected pick(event: Event): void {
    this.picked.set((event.target as HTMLSelectElement).value);
  }

  protected addPicked(): void {
    const chosen = this.chosen();
    if (chosen) this.store.add(chosen);
    this.picked.set('');
  }

  protected rename(applicationId: string, event: Event): void {
    this.store.rename(applicationId, (event.target as HTMLInputElement).value);
  }
}
