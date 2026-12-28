import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlField } from '../../../ui/patterns/field';
import { FlPageHeader } from '../../../ui/patterns/page-header';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlEmptyState, FlLoadingState } from '../../../ui/patterns/states';
import { FlButton } from '../../../ui/primitives/button';
import { FlStatus } from '../../../ui/primitives/status';
import { StackAccess } from '../data/stack-access';
import { StackImportStore } from '../data/stack-import.store';
import { stackLink, stackQuery } from '../data/stack-links';
import { StackImportPlan } from '../ui/stack-import-plan';

@Component({
  selector: 'app-import-stack-page',
  imports: [
    RouterLink,
    FlAlert,
    FlButton,
    FlEmptyState,
    FlField,
    FlLoadingState,
    FlPageHeader,
    FlPanel,
    FlStatus,
    StackImportPlan,
  ],
  providers: [StackImportStore],
  template: `
    <div class="fl-page">
      <fl-page-header title="Import a stack" [breadcrumb]="breadcrumb">
        <span headerMeta>From a stack file. You see what it creates before anything starts.</span>
      </fl-page-header>

      @if (!store.loaded()) {
        <fl-panel><fl-loading-state [rows]="4" /></fl-panel>
      } @else if (!access.mayImport()) {
        <fl-panel>
          <fl-empty-state
            title="You cannot import a stack"
            body="Ask someone who can create applications in this project."
          >
            <a flButton routerLink="/apps/applications">Back to applications</a>
          </fl-empty-state>
        </fl-panel>
      } @else if (store.clusters().length === 0) {
        <fl-panel>
          <fl-empty-state
            title="No active cluster"
            body="The applications of a stack need a cluster to run on."
          />
        </fl-panel>
      } @else {
        <fl-panel>
          <div class="grid gap-4 md:grid-cols-2">
            <fl-field label="Project" for="import-project">
              <span class="fl-select-wrap">
                <select
                  id="import-project"
                  class="fl-select"
                  [disabled]="busy()"
                  (change)="store.place({ projectId: valueOf($event) })"
                >
                  <option value="" [selected]="!store.projectId()">Choose a project</option>
                  @for (p of store.projects(); track p.id) {
                    <option [value]="p.id" [selected]="p.id === store.projectId()">
                      {{ p.name }}
                    </option>
                  }
                </select>
              </span>
            </fl-field>
            <fl-field label="Cluster" for="import-cluster">
              <span class="fl-select-wrap">
                <select
                  id="import-cluster"
                  class="fl-select"
                  [disabled]="busy()"
                  (change)="store.place({ clusterId: valueOf($event) })"
                >
                  <option value="" [selected]="!store.clusterId()">Choose a cluster</option>
                  @for (c of store.clusters(); track c.id) {
                    <option [value]="c.id" [selected]="c.id === store.clusterId()">
                      {{ c.name }}
                    </option>
                  }
                </select>
              </span>
            </fl-field>
          </div>
          @if (store.oneServer()) {
            <label class="fl-check mt-3">
              <input
                type="checkbox"
                [checked]="store.onControlPlane()"
                [disabled]="busy()"
                (change)="store.allowControlPlane($any($event.target).checked)"
              />
              Let applications keep their data on this cluster's only server
            </label>
          }
          <div class="mt-4 flex flex-wrap items-center gap-3">
            <input
              #picker
              type="file"
              class="hidden"
              accept=".yaml,.yml"
              aria-label="Stack file"
              data-testid="stack-file"
              (change)="picked($event)"
            />
            <button flButton type="button" [disabled]="busy()" (click)="picker.click()">
              {{ store.file() ? 'Choose another file' : 'Choose a stack file' }}
            </button>
            @if (store.file(); as file) {
              <span class="fl-mono">{{ file.name }}</span>
              @if (!store.ready()) {
                <span class="text-fl-ink-muted">Choose where it goes.</span>
              }
            }
          </div>
        </fl-panel>

        @if (store.doing() === 'check' && !store.outcome()) {
          <fl-panel><fl-loading-state [rows]="4" /></fl-panel>
        }
        @if (store.outcome()) {
          <app-stack-import-plan />
        }
        @if (store.error(); as message) {
          <fl-alert tone="error" [title]="errorTitle()">{{ message }}</fl-alert>
        }
        @if (verdict(); as said) {
          <fl-alert [tone]="said.tone" [title]="said.title" data-testid="import-verdict">
            {{ said.body }}
            @if (store.outcome()!.stackId; as id) {
              @if (!store.outcome()!.planOnly) {
                <a
                  alertActions
                  class="fl-link"
                  [routerLink]="linkTo(id)"
                  [queryParams]="queryOf(store.projectId())"
                  >Open the stack</a
                >
              }
            }
          </fl-alert>
        }
        @if (store.doing() === 'import') {
          <fl-status tone="progress" label="Importing. This can take some minutes." />
        }
        @if (store.file() && !store.done()) {
          <div class="flex justify-end gap-2">
            <a flButton="ghost" routerLink="/apps/applications">Cancel</a>
            <button
              flButton
              type="button"
              [disabled]="!store.ready() || busy()"
              (click)="store.check()"
              data-testid="check-import"
            >
              {{ store.doing() === 'check' ? 'Checking…' : 'Check again' }}
            </button>
            <button
              flButton="primary"
              type="button"
              [disabled]="!store.mayStart()"
              (click)="store.start()"
              data-testid="start-import"
            >
              Import
            </button>
          </div>
        }
      }
    </div>
  `,
})
export class ImportStackPage {
  protected readonly store = inject(StackImportStore);
  protected readonly access = inject(StackAccess);

  protected readonly breadcrumb = [
    { label: 'Applications', link: '/apps/applications' },
    { label: 'Import a stack' },
  ];
  protected readonly linkTo = stackLink;
  protected readonly queryOf = stackQuery;
  protected readonly busy = computed(() => !!this.store.doing());
  protected readonly errorTitle = computed(() =>
    this.store.outcome() ? 'The import did not finish' : 'The file could not be checked',
  );

  protected readonly verdict = computed(() => {
    const outcome = this.store.outcome();
    if (!outcome || this.store.doing() || this.store.error()) return null;
    if (this.store.stale()) {
      return { tone: 'info' as const, title: 'Something changed', body: 'Check again to go on.' };
    }
    if (outcome.planOnly) {
      return outcome.ok
        ? null
        : {
            tone: 'warning' as const,
            title: 'Not ready to import',
            body: 'Nothing is created until what is marked above is solved.',
          };
    }
    if (!outcome.ok) {
      return {
        tone: 'error' as const,
        title: 'Not everything was created',
        body: 'Check again and import once more: only what is missing is created.',
      };
    }
    return outcome.components.some((c) => c.action === 'created')
      ? {
          tone: 'info' as const,
          title: `${outcome.name} is on its way`,
          body: 'Builds and installs go on by themselves.',
        }
      : {
          tone: 'info' as const,
          title: 'Everything was already there',
          body: 'Nothing was created.',
        };
  });

  constructor() {
    void this.store.load();
  }

  protected valueOf(event: Event): string {
    return (event.target as HTMLSelectElement).value;
  }

  protected picked(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (file) void this.store.pick(file);
  }
}
