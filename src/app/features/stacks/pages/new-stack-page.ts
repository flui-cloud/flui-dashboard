import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlField } from '../../../ui/patterns/field';
import { FlPageHeader } from '../../../ui/patterns/page-header';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlEmptyState, FlLoadingState } from '../../../ui/patterns/states';
import { FlButton } from '../../../ui/primitives/button';
import { ToastService } from '../../../shared/services/toast.service';
import { ApplicationService } from '../../service/application.service';
import { ProjectsService } from '../../service/projects.service';
import { StackAccess } from '../data/stack-access';
import { StackEditorStore } from '../data/stack-editor.store';
import type { Problem } from '../data/copy-errors';
import { failedTitle, stackErrorText } from '../data/stack-errors';
import { stackLink, stackQuery } from '../data/stack-links';
import { StacksService } from '../data/stacks.service';
import { StackComponentsEditor } from '../ui/stack-components-editor';
import { StackSharedEditor } from '../ui/stack-shared-editor';

@Component({
  selector: 'app-new-stack-page',
  imports: [
    RouterLink,
    FlAlert,
    FlButton,
    FlEmptyState,
    FlField,
    FlLoadingState,
    FlPageHeader,
    FlPanel,
    StackComponentsEditor,
    StackSharedEditor,
  ],
  providers: [StackEditorStore],
  template: `
    <div class="fl-page">
      <fl-page-header title="Group into a stack" [breadcrumb]="breadcrumb">
        <span headerMeta>
          Applications that belong together, shown as one. Nothing restarts and nothing moves.
        </span>
      </fl-page-header>

      @if (!access.mayWrite()) {
        <fl-panel>
          <fl-empty-state
            title="You cannot create a stack"
            body="Ask someone who can change applications in this project."
          >
            <a flButton routerLink="/apps/applications">Back to applications</a>
          </fl-empty-state>
        </fl-panel>
      } @else if (!loaded()) {
        <fl-panel><fl-loading-state [rows]="4" /></fl-panel>
      } @else if (listError()) {
        <fl-alert tone="error" title="Could not load the applications">{{ listError() }}</fl-alert>
      } @else if (store.candidates().length === 0) {
        <fl-panel>
          <fl-empty-state
            title="No application to group"
            body="Only applications of a project that are not in a stack yet can be grouped."
          >
            <a flButton routerLink="/apps/applications">Back to applications</a>
          </fl-empty-state>
        </fl-panel>
      } @else {
        <fl-panel>
          <div class="grid gap-4 md:grid-cols-2">
            <fl-field
              label="Start from"
              for="stack-start"
              hint="What it is linked to is added below, with the reason."
            >
              <span class="fl-select-wrap">
                <select id="stack-start" class="fl-select" (change)="pick($event)">
                  <option value="" [selected]="!startId()">Choose an application</option>
                  @for (c of store.candidates(); track c.applicationId) {
                    <option [value]="c.applicationId" [selected]="c.applicationId === startId()">
                      {{ c.title }} · {{ projectName(c.projectId) }}
                    </option>
                  }
                </select>
              </span>
            </fl-field>
            <fl-field label="Stack name" for="stack-name">
              <div class="fl-input">
                <input
                  id="stack-name"
                  autocomplete="off"
                  maxlength="100"
                  [value]="name()"
                  (input)="onName($event)"
                />
              </div>
            </fl-field>
          </div>
        </fl-panel>

        @if (startId()) {
          <app-stack-components-editor />
          <app-stack-shared-editor />
        }
        @if (error(); as message) {
          <fl-alert tone="error" [title]="message.title">{{ message.text }}</fl-alert>
        }
        <div class="flex justify-end gap-2">
          <a flButton="ghost" routerLink="/apps/applications">Cancel</a>
          <button
            flButton="primary"
            type="button"
            [disabled]="!ready()"
            (click)="create()"
            data-testid="create-stack"
          >
            {{ saving() ? 'Creating…' : 'Create stack' }}
          </button>
        </div>
      }
    </div>
  `,
})
export class NewStackPage {
  protected readonly store = inject(StackEditorStore);
  protected readonly access = inject(StackAccess);
  private readonly apps = inject(ApplicationService);
  private readonly projects = inject(ProjectsService);
  private readonly stacks = inject(StacksService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly asked = inject(ActivatedRoute).snapshot.queryParamMap.get('app');

  protected readonly breadcrumb = [
    { label: 'Applications', link: '/apps/applications' },
    { label: 'Group into a stack' },
  ];
  protected readonly loaded = signal(false);
  protected readonly listError = this.apps.errorMessage;
  protected readonly startId = signal('');
  protected readonly name = signal('');
  protected readonly saving = signal(false);
  protected readonly error = signal<Problem | null>(null);
  protected readonly ready = computed(
    () =>
      !!this.startId() &&
      !!this.name().trim() &&
      !this.saving() &&
      this.store.suggestions() !== 'loading' &&
      this.store.valid(),
  );

  constructor() {
    void this.load();
    effect(() => {
      if (!this.loaded() || !this.asked) return;
      untracked(() => this.start(this.asked!));
    });
  }

  private async load(): Promise<void> {
    if (this.projects.projects().length === 0) this.projects.loadProjects();
    await this.apps.loadApplications().catch(() => undefined);
    this.loaded.set(true);
  }

  protected projectName(id: string): string {
    return this.projects.projects().find((p) => p.id === id)?.name ?? 'Project';
  }

  protected pick(event: Event): void {
    this.start((event.target as HTMLSelectElement).value);
  }

  protected onName(event: Event): void {
    this.name.set((event.target as HTMLInputElement).value);
    this.error.set(null);
  }

  private start(applicationId: string): void {
    const chosen = this.store.candidates().find((c) => c.applicationIds.includes(applicationId));
    this.startId.set(chosen?.applicationId ?? '');
    this.error.set(null);
    if (!chosen) return;
    this.name.set(chosen.title);
    void this.store.startFrom(chosen);
  }

  protected async create(): Promise<void> {
    const projectId = this.store.projectId();
    if (!this.ready() || !projectId) return;
    this.saving.set(true);
    this.error.set(null);
    try {
      const stack = await this.stacks.create(projectId, {
        name: this.name().trim(),
        ...this.store.request(),
      });
      this.apps.loadApplications().catch(() => undefined);
      this.toast.showSuccess(`${stack.name} is a stack now`);
      void this.router.navigate(stackLink(stack.id), {
        queryParams: stackQuery(projectId),
        replaceUrl: true,
      });
    } catch (error) {
      this.error.set({
        title: failedTitle(error, 'The stack was not created'),
        text: stackErrorText(error, { doing: 'compose', nameOf: this.store.nameOf }),
      });
    } finally {
      this.saving.set(false);
    }
  }
}
