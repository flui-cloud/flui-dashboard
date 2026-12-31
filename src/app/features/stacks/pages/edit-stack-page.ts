import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlPageHeader } from '../../../ui/patterns/page-header';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlEmptyState, FlErrorState, FlLoadingState } from '../../../ui/patterns/states';
import { FlButton } from '../../../ui/primitives/button';
import { ToastService } from '../../../shared/services/toast.service';
import { StackEditorStore } from '../data/stack-editor.store';
import type { Problem } from '../data/copy-errors';
import { failedTitle, stackErrorText } from '../data/stack-errors';
import { stackLink, stackQuery } from '../data/stack-links';
import { StackPageStore } from '../data/stack-page.store';
import { composition, previewFilesGo } from '../data/stack-view';
import { StackDetail, StacksService } from '../data/stacks.service';
import { StackComponentsEditor } from '../ui/stack-components-editor';
import { StackSharedEditor } from '../ui/stack-shared-editor';

@Component({
  selector: 'app-edit-stack-page',
  imports: [
    RouterLink,
    FlAlert,
    FlButton,
    FlEmptyState,
    FlErrorState,
    FlLoadingState,
    FlPageHeader,
    FlPanel,
    StackComponentsEditor,
    StackSharedEditor,
  ],
  providers: [StackEditorStore, StackPageStore],
  template: `
    <div class="fl-page">
      @switch (page.state()) {
        @case ('loading') {
          <fl-panel><fl-loading-state [rows]="6" /></fl-panel>
        }
        @case ('missing') {
          <fl-panel>
            <fl-empty-state
              title="Stack not found"
              body="It may have been dissolved, or you may not see it."
            >
              <a flButton routerLink="/apps/applications">Back to applications</a>
            </fl-empty-state>
          </fl-panel>
        }
        @case ('error') {
          <fl-panel>
            <fl-error-state
              title="Could not load the stack"
              [reason]="page.errorText()"
              (retry)="page.refresh()"
            />
          </fl-panel>
        }
        @default {
          <fl-page-header title="Edit components" [breadcrumb]="breadcrumb()">
            <span headerMeta>
              What you take out leaves the stack and keeps running. Nothing restarts.
            </span>
          </fl-page-header>
          @if (!page.listRead()) {
            <fl-panel><fl-loading-state [rows]="4" /></fl-panel>
          } @else if (page.mayChange()) {
            <app-stack-components-editor />
            <app-stack-shared-editor />
            @if (error(); as message) {
              <fl-alert tone="error" [title]="message.title">{{ message.text }}</fl-alert>
            }
            @if (overtaken()) {
              <fl-alert
                tone="warning"
                title="Somebody changed this stack while the page was open"
                data-testid="stack-overtaken"
              >
                Nothing was saved. Load what is there now, then make your change again.
                <button alertActions flButton size="sm" type="button" (click)="loadAgain()">
                  Load it again
                </button>
              </fl-alert>
            }
            @if (filesGo(); as files) {
              <p class="text-fl-body-sm text-fl-ink-muted" data-testid="preview-files-go">
                {{ files }}
              </p>
            }
            <div class="flex justify-end gap-2">
              <a flButton="ghost" [routerLink]="backLink()" [queryParams]="backQuery()">Cancel</a>
              <button
                flButton="primary"
                type="button"
                [disabled]="saving() || !!overtaken() || !store.valid()"
                (click)="save()"
                data-testid="save-stack"
              >
                {{ saving() ? 'Saving…' : 'Save changes' }}
              </button>
            </div>
          } @else {
            <fl-panel>
              <fl-empty-state
                title="You cannot change this stack"
                body="Only someone who may change all of its applications can."
              >
                <a flButton [routerLink]="backLink()" [queryParams]="backQuery()">
                  Back to the stack
                </a>
              </fl-empty-state>
            </fl-panel>
          }
        }
      }
    </div>
  `,
})
export class EditStackPage {
  protected readonly page = inject(StackPageStore);
  protected readonly store = inject(StackEditorStore);
  private readonly stacks = inject(StacksService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly id = this.route.snapshot.paramMap.get('id') ?? '';
  private opened = false;

  protected readonly saving = signal(false);
  protected readonly error = signal<Problem | null>(null);
  /** What is there now, when it is not what this change began from. */
  protected readonly overtaken = signal<StackDetail | null>(null);
  private before: StackDetail | null = null;
  protected readonly filesGo = computed(() => {
    const stack = this.page.stack();
    return (
      stack &&
      previewFilesGo(
        stack,
        this.store.components().flatMap((c) => c.applicationIds),
      )
    );
  });
  protected readonly backLink = computed(() => stackLink(this.id));
  protected readonly backQuery = computed(() => stackQuery(this.page.stack()?.projectId));
  protected readonly breadcrumb = computed(() => [
    { label: 'Applications', link: '/apps/applications' },
    { label: this.page.stack()?.name ?? '', link: this.backLink() },
    { label: 'Edit components' },
  ]);

  constructor() {
    this.page.open(this.id, this.route.snapshot.queryParamMap.get('project'));
    effect(() => {
      const stack = this.page.stack();
      if (!stack || this.opened || !this.page.listRead() || !this.page.mayChange()) return;
      this.opened = true;
      untracked(() => this.beginFrom(stack));
    });
  }

  protected loadAgain(): void {
    const now = this.overtaken();
    if (!now) return;
    this.overtaken.set(null);
    this.beginFrom(now);
  }

  private beginFrom(stack: StackDetail): void {
    this.before = stack;
    void this.store.open(stack);
  }

  /** The whole list is sent, so it is read once more: the API does not say when it is no longer the one shown. */
  protected async save(): Promise<void> {
    const stack = this.page.stack();
    if (!stack || !this.before || this.saving() || !this.store.valid()) return;
    this.saving.set(true);
    this.error.set(null);
    try {
      const now = await this.stacks.read(stack.id, stack.projectId);
      if (composition(now) !== composition(this.before)) {
        this.overtaken.set(now);
        return;
      }
      await this.stacks.setComponents(stack, this.store.request());
      this.page.reloadList();
      this.toast.showSuccess(`${stack.name} is up to date`);
      void this.router.navigate(this.backLink(), {
        queryParams: this.backQuery(),
        replaceUrl: true,
      });
    } catch (error) {
      this.error.set({
        title: failedTitle(error, 'The stack was not changed'),
        text: stackErrorText(error, { doing: 'compose', nameOf: this.store.nameOf }),
      });
    } finally {
      this.saving.set(false);
    }
  }
}
