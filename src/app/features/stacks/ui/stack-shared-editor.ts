import { Component, computed, inject, signal } from '@angular/core';
import { FlField } from '../../../ui/patterns/field';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlTable } from '../../../ui/patterns/table';
import { FlButton } from '../../../ui/primitives/button';
import { addressProblem, nameProblem } from '../data/stack-draft';
import type { DraftDependency } from '../data/stack-draft';
import { StackEditorStore } from '../data/stack-editor.store';

const ADDRESS = 'address';

@Component({
  selector: 'app-stack-shared-editor',
  imports: [FlPanel, FlTable, FlButton, FlField],
  template: `
    <fl-panel title="Shared dependencies" [count]="store.dependencies().length" [flush]="true">
      <p class="px-4 py-3 text-fl-body-sm text-fl-ink-muted">
        What the stack uses and does not own, such as a database other applications use too.
      </p>
      @if (store.sharedLocked()) {
        <p class="px-4 pb-3 text-fl-body-sm" role="status">
          Their addresses are masked. Turn off "Mask sensitive values" to change them.
        </p>
      }
      @if (store.dependencies().length || proposed().length) {
        <div class="fl-table-wrap">
          <table flTable>
            <thead>
              <tr>
                <th scope="col">What it is</th>
                <th scope="col">Name in the stack</th>
                <th scope="col" class="is-fit"><span class="fl-sr">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              @for (d of store.dependencies(); track $index; let i = $index) {
                <tr data-testid="draft-shared">
                  <td class="whitespace-normal">
                    <div class="font-medium">{{ d.title || d.name }}</div>
                    @if (d.gone || d.hidden) {
                      <div class="text-fl-caption text-fl-ink-muted">
                        {{ d.gone ? 'It was deleted. Take it out.' : 'Not visible to you' }}
                      </div>
                    }
                  </td>
                  <td>
                    @if (d.hidden || store.sharedLocked()) {
                      {{ d.name }}
                    } @else {
                      <div
                        class="fl-field"
                        [class.is-invalid]="!!store.dependencyProblems().get(d)"
                      >
                        <label class="fl-sr" [for]="'shared-name-' + i"
                          >Name of {{ d.title }}</label
                        >
                        <div class="fl-input">
                          <input
                            autocomplete="off"
                            spellcheck="false"
                            maxlength="40"
                            [id]="'shared-name-' + i"
                            [value]="d.name"
                            (change)="rename(d, $event)"
                          />
                        </div>
                        @if (store.dependencyProblems().get(d); as problem) {
                          <span class="fl-field__error whitespace-normal" role="alert">{{
                            problem
                          }}</span>
                        }
                      </div>
                    }
                  </td>
                  <td class="is-fit is-num">
                    @if (!store.sharedLocked() && (!d.hidden || d.gone)) {
                      <button
                        flButton="ghost"
                        size="sm"
                        type="button"
                        [attr.aria-label]="'Take out ' + (d.title || d.name)"
                        (click)="store.unshare(d)"
                      >
                        Take out
                      </button>
                    }
                  </td>
                </tr>
              }
              @for (p of proposed(); track p.applicationId) {
                <tr data-testid="proposed-shared">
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
                    <button
                      flButton
                      size="sm"
                      type="button"
                      [attr.aria-label]="'Add ' + p.title + ' as a shared dependency'"
                      (click)="store.share(p)"
                    >
                      Add
                    </button>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
      @if (!store.sharedLocked()) {
        <div class="flex flex-wrap items-start gap-3 border-t border-fl-border-subtle px-4 py-3">
          <span class="fl-select-wrap">
            <select
              class="fl-select fl-select--sm"
              aria-label="What to share"
              data-testid="shared-choice"
              (change)="pick($event)"
            >
              <option value="" [selected]="!picked()">Share something…</option>
              <option [value]="outside" [selected]="picked() === outside">
                An address outside Flui
              </option>
              @for (o of store.shareable(); track o.applicationId) {
                <option [value]="o.applicationId" [selected]="picked() === o.applicationId">
                  {{ o.title }}
                </option>
              }
            </select>
          </span>
          @if (picked() === outside) {
            <fl-field label="Host or URL" for="shared-address" [error]="addressError()">
              <div class="fl-input">
                <input
                  id="shared-address"
                  autocomplete="off"
                  spellcheck="false"
                  placeholder="https://api.example.com"
                  [value]="address()"
                  (input)="onAddress($event)"
                />
              </div>
            </fl-field>
            <fl-field label="Name" for="shared-address-name" [error]="addressNameError()">
              <div class="fl-input">
                <input
                  id="shared-address-name"
                  autocomplete="off"
                  spellcheck="false"
                  maxlength="40"
                  placeholder="mail"
                  [value]="addressName()"
                  (input)="onAddressName($event)"
                />
              </div>
            </fl-field>
          }
          <button
            flButton
            size="sm"
            type="button"
            [disabled]="!ready()"
            (click)="addPicked()"
            data-testid="add-shared"
          >
            Add
          </button>
        </div>
      }
    </fl-panel>
  `,
})
export class StackSharedEditor {
  protected readonly store = inject(StackEditorStore);
  protected readonly outside = ADDRESS;
  protected readonly picked = signal('');
  protected readonly address = signal('');
  protected readonly addressName = signal('');

  protected readonly proposed = computed(() =>
    this.store.sharedLocked() ? [] : this.store.proposedShared(),
  );

  private readonly chosen = computed(() =>
    this.store.shareable().find((o) => o.applicationId === this.picked()),
  );
  private readonly names = computed(() => [
    ...this.store.components().map((c) => c.name),
    ...this.store.dependencies().map((d) => d.name),
  ]);
  protected readonly addressError = computed(() =>
    this.address() ? addressProblem(this.address()) : null,
  );
  protected readonly addressNameError = computed(() => {
    const name = this.addressName();
    return name ? nameProblem(name, [...this.names(), name]) : null;
  });
  protected readonly ready = computed(() => {
    if (this.picked() !== ADDRESS) return !!this.chosen();
    return (
      !!this.address() && !!this.addressName() && !this.addressError() && !this.addressNameError()
    );
  });

  protected pick(event: Event): void {
    this.picked.set((event.target as HTMLSelectElement).value);
  }

  protected onAddress(event: Event): void {
    this.address.set((event.target as HTMLInputElement).value.trim());
  }

  protected onAddressName(event: Event): void {
    this.addressName.set((event.target as HTMLInputElement).value.trim());
  }

  protected rename(dependency: DraftDependency, event: Event): void {
    this.store.renameShared(dependency, (event.target as HTMLInputElement).value);
  }

  protected addPicked(): void {
    if (!this.ready()) return;
    const chosen = this.chosen();
    if (chosen) this.store.share(chosen);
    else this.store.shareAddress(this.addressName(), this.address());
    this.picked.set('');
    this.address.set('');
    this.addressName.set('');
  }
}
