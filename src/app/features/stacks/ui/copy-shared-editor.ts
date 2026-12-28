import { Component, computed, inject, input } from '@angular/core';
import { ApplicationService } from '../../service/application.service';
import { FlPanel } from '../../../ui/patterns/panel';
import { CopyDraftStore, DependencyChoice } from '../data/copy-draft.store';
import type { StackDetail } from '../data/stacks.service';

const ADDRESS = 'address';

/** What the copy uses in the place of a shared dependency that cannot simply be shared. */
@Component({
  selector: 'app-copy-shared-editor',
  imports: [FlPanel],
  template: `
    @if (asked().length) {
      <fl-panel title="Shared dependencies" [flush]="true">
        <ul class="divide-y divide-fl-border-subtle text-fl-body">
          @for (dependency of asked(); track dependency.name) {
            @let choice = choiceOf(dependency.name);
            <li
              class="flex flex-col gap-2 px-4 py-2.5 sm:flex-row sm:items-center"
              data-testid="copy-shared"
            >
              <span class="min-w-0 truncate font-medium sm:w-48">{{ dependency.name }}</span>
              <span class="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                <span class="fl-select-wrap">
                  <select
                    class="fl-select fl-select--sm"
                    [attr.aria-label]="'What the copy uses for ' + dependency.name"
                    (change)="pick(dependency.name, $event)"
                  >
                    <option value="" [selected]="!choice">Choose what to use</option>
                    @for (app of applications(); track app.id) {
                      <option [value]="app.id" [selected]="app.id === choice?.applicationId">
                        {{ app.name }}
                      </option>
                    }
                    <option [value]="address" [selected]="choice?.address !== undefined">
                      An address outside Flui
                    </option>
                  </select>
                </span>
                @if (choice?.address !== undefined) {
                  <span class="fl-input min-w-40 flex-1">
                    <input
                      autocomplete="off"
                      spellcheck="false"
                      placeholder="https://api.example.com"
                      [attr.aria-label]="'Address for ' + dependency.name"
                      [value]="choice!.address"
                      (change)="write(dependency.name, $event)"
                    />
                  </span>
                }
              </span>
            </li>
          }
        </ul>
      </fl-panel>
    }
  `,
  host: { '[class.hidden]': '!asked().length' },
})
export class CopySharedEditor {
  protected readonly draft = inject(CopyDraftStore);
  private readonly apps = inject(ApplicationService);

  readonly stack = input.required<StackDetail>();
  protected readonly address = ADDRESS;

  private readonly clusterId = computed(() => this.draft.clusterId() ?? this.stack().clusterId);
  /** The stack asks about these on every copy; on another cluster, what stays behind has to be stood in for. */
  protected readonly asked = computed(() =>
    this.stack().sharedDependencies.filter(
      (d) =>
        d.onCopy === 'ask' || (!!d.applicationId && this.clusterId() !== this.stack().clusterId),
    ),
  );
  protected readonly applications = computed(() =>
    this.apps.applications().filter((app) => app.clusterId === this.clusterId()),
  );

  protected choiceOf(name: string): DependencyChoice | undefined {
    return this.draft.dependencies()[name];
  }

  protected pick(name: string, event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    if (value === ADDRESS) this.draft.setDependency(name, { address: '' });
    else this.draft.setDependency(name, value ? { applicationId: value } : {});
  }

  protected write(name: string, event: Event): void {
    this.draft.setDependency(name, { address: (event.target as HTMLInputElement).value.trim() });
  }
}
