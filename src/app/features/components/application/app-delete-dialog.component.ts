import { Component, OnInit, computed, inject, input, signal, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { provideIcons } from '@ng-icons/core';
import { lucideX } from '@ng-icons/lucide';
import { ApplicationService, RemovalPreview } from '../../service/application.service';
import { CatalogService } from '../../service/catalog.service';
import { NotificationService } from '../../../core/services/notification.service';
import { ToastService } from '../../../shared/services/toast.service';
import { AppGroupView, Application } from '../../model/application.models';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlButton } from '../../../ui/primitives/button';
import { FlIcon } from '../../../ui/primitives/icon';
import { FlSpinner } from '../../../ui/primitives/spinner';
import {
  RemovalOutcome,
  outcomeOf,
  outcomeShown,
  outcomeText,
  shownServices,
} from '../../model/removal-preview';
import { AppRemovalImpactComponent } from './app-removal-impact.component';
import { FlDialogFocus } from '../../../ui/overlays/dialog-focus';

@Component({
  selector: 'app-delete-dialog',
  host: { class: 'contents' },
  imports: [
    AppRemovalImpactComponent,
    FlDialogFocus,
    FormsModule,
    FlPanel,
    FlAlert,
    FlButton,
    FlIcon,
    FlSpinner,
  ],
  providers: [provideIcons({ lucideX })],
  template: `
    @if (offered() && compact()) {
      <fl-panel [title]="deleteButtonText()" data-testid="danger-line">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <p class="min-w-0 text-fl-body-sm text-fl-ink-muted">
            <ng-content />
          </p>
          <button
            flButton="secondary"
            size="sm"
            type="button"
            class="text-fl-danger"
            (click)="openDelete()"
          >
            {{ removing() ? 'Ask for the removal again' : deleteButtonText() }}
          </button>
        </div>
      </fl-panel>
    } @else if (offered()) {
      <fl-panel [title]="deleteButtonText()">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <p class="min-w-0 text-fl-body-sm text-fl-ink-muted">{{ deleteSubtext() }}</p>
          <button
            flButton="secondary"
            size="sm"
            type="button"
            class="text-fl-danger"
            (click)="openDelete()"
          >
            {{ removing() ? 'Ask for the removal again' : 'Delete' }}
          </button>
        </div>
      </fl-panel>
    }

    @if (showModal()) {
      <div
        class="fl-backdrop fixed inset-0 z-50 flex items-center justify-center p-4"
        (click)="closeDelete()"
      >
        <div
          class="fl-dialog"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="app-delete-title"
          flDialogFocus
          (dismissed)="isDeleting() || closeDelete()"
          (click)="$event.stopPropagation()"
        >
          <header class="fl-dialog__header">
            <h2 class="fl-dialog__title" id="app-delete-title">{{ deleteHeading() }}</h2>
            <button
              type="button"
              class="fl-dialog__close"
              aria-label="Close"
              [disabled]="isDeleting()"
              (click)="closeDelete()"
            >
              <fl-icon name="lucideX" />
            </button>
          </header>

          <div class="fl-dialog__body">
            <p class="text-fl-ink-muted">This action is permanent and cannot be undone.</p>
            @if (removing()) {
              <p data-testid="already-removing">
                A removal was already asked for. Ask again only if it has stopped.
              </p>
            }

            <div class="flex flex-col gap-2">
              <p>The following will be permanently deleted:</p>
              <ul
                class="flex max-h-48 flex-col gap-1 overflow-auto rounded-fl-md border border-fl-border px-3 py-2"
              >
                @for (c of deleteTargets(); track c.id) {
                  <li class="flex items-center justify-between gap-2">
                    <span class="truncate font-medium text-fl-ink">{{ componentRole(c) }}</span>
                    <span class="fl-mono shrink-0 truncate text-fl-caption text-fl-ink-muted">{{
                      c.slug
                    }}</span>
                  </li>
                }
              </ul>
            </div>

            <div data-testid="data-impact">
              @if (preview(); as shown) {
                <app-removal-impact [preview]="shown" />
              } @else if (previewFailed()) {
                <fl-alert tone="error" title="Could not check what this deletes">
                  Databases may go with it, so nothing is deleted until they can be listed.
                  <button
                    alertActions
                    flButton
                    size="sm"
                    type="button"
                    data-testid="preview-again"
                    (click)="loadPreview()"
                  >
                    Try again
                  </button>
                </fl-alert>
              } @else {
                <p class="flex items-center gap-2 text-fl-body-sm text-fl-ink-muted">
                  <fl-spinner label="Checking what this removes" />
                  Checking what this removes…
                </p>
              }
            </div>

            <div class="fl-field">
              <label class="fl-field__label" for="app-delete-confirm">
                Type <span class="fl-mono">{{ deleteToken() }}</span> to confirm
              </label>
              <div class="fl-input fl-input--lg">
                <input
                  id="app-delete-confirm"
                  type="text"
                  [ngModel]="confirmInput()"
                  (ngModelChange)="confirmInput.set($event)"
                  [disabled]="isDeleting()"
                  autocomplete="off"
                  autocapitalize="off"
                  spellcheck="false"
                />
              </div>
            </div>

            @if (deleteError()) {
              <fl-alert tone="error" title="Deletion failed">{{ deleteError() }}</fl-alert>
            }
          </div>

          <footer class="fl-dialog__footer">
            <button
              flButton="ghost"
              type="button"
              (click)="closeDelete()"
              [disabled]="isDeleting()"
            >
              Cancel
            </button>
            <button
              flButton="danger"
              type="button"
              (click)="executeDelete()"
              [disabled]="!canConfirmDelete()"
            >
              @if (isDeleting()) {
                <fl-spinner label="Deleting" />
                Deleting…
              } @else {
                {{ deleteButtonText() }}
              }
            </button>
          </footer>
        </div>
      </div>
    }
  `,
})
export class AppDeleteDialogComponent implements OnInit {
  private readonly appService = inject(ApplicationService);
  private readonly catalog = inject(CatalogService);
  private readonly notifications = inject(NotificationService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);

  readonly group = input<AppGroupView | null>(null);
  readonly primary = input<Application | null>(null);
  readonly listRoute = input<string>('/apps/applications');
  /** One line with the delete button, beside what the page projects into it. */
  readonly compact = input(false);

  /** Opens at once and shows nothing else, for a page with its own way in. The page stays where it is. */
  readonly askNow = input(false);

  readonly deleted = output<void>();
  readonly closed = output<void>();

  protected readonly showModal = signal(false);
  protected readonly confirmInput = signal('');
  protected readonly isDeleting = signal(false);
  protected readonly deleteError = signal<string | null>(null);
  protected readonly preview = signal<RemovalPreview | null>(null);
  protected readonly previewFailed = signal(false);
  private round = 0;

  protected readonly isComposed = computed(() => this.group()?.type === 'composed');
  protected readonly deleteTargets = computed(() => this.group()?.components ?? []);
  protected readonly deleteToken = computed(() => this.group()?.name ?? '');

  protected readonly offered = computed(() => {
    const g = this.group();
    const p = this.primary();
    return !this.askNow() && !!g && !!p && !p.systemProtected && g.status !== 'deleted';
  });
  /** A removal that stopped half way leaves the application like this: it can be asked for again. */
  protected readonly removing = computed(
    () => this.group()?.status === 'deleting' || this.primary()?.status === 'deleting',
  );

  protected readonly deleteHeading = computed(() =>
    this.isComposed() ? 'Delete this stack' : 'Delete this application',
  );
  protected readonly deleteSubtext = computed(() =>
    this.isComposed()
      ? `Permanently removes the stack and all ${this.deleteTargets().length} component(s) and their resources.`
      : 'Permanently removes this application and all its resources.',
  );
  protected readonly deleteButtonText = computed(() =>
    this.isComposed() ? 'Delete stack' : 'Delete application',
  );
  protected readonly canConfirmDelete = computed(() => {
    const token = this.deleteToken().trim().toLowerCase();
    return (
      !this.isDeleting() &&
      !!this.preview() &&
      token.length > 0 &&
      this.confirmInput().trim().toLowerCase() === token
    );
  });

  protected componentRole(c: Application): string {
    const labels = c.labels as Record<string, string> | undefined;
    return labels?.['flui.cloud/composed-component'] ?? c.name;
  }

  ngOnInit(): void {
    if (this.askNow()) this.openDelete();
  }

  protected openDelete(): void {
    this.confirmInput.set('');
    this.deleteError.set(null);
    this.showModal.set(true);
    void this.loadPreview();
  }

  protected async loadPreview(): Promise<void> {
    const p = this.primary();
    const round = ++this.round;
    this.preview.set(null);
    this.previewFailed.set(false);
    if (!p) return;
    try {
      const preview = await this.appService.getRemovalPreview(p.id);
      if (round === this.round) this.preview.set(preview);
    } catch {
      if (round === this.round) this.previewFailed.set(true);
    }
  }

  protected closeDelete(): void {
    if (this.isDeleting()) return;
    this.showModal.set(false);
    this.closed.emit();
  }

  protected async executeDelete(): Promise<void> {
    if (!this.canConfirmDelete()) return;
    const g = this.group();
    const p = this.primary();
    const preview = this.preview();
    if (!g || !p || !preview) return;

    this.isDeleting.set(true);
    this.deleteError.set(null);
    const services = shownServices(preview);
    try {
      let outcome = outcomeShown(preview);
      if (g.type === 'composed' && g.catalogInstallId) {
        const result = await this.catalog.uninstall(g.catalogInstallId, services);
        if (result?.servicesRemoved) outcome = outcomeOf(result);
        const componentIds = result?.applicationIds?.length
          ? result.applicationIds
          : g.components.map((c) => c.id);
        this.appService.trackBundleUninstall(componentIds, result?.operationId, g.name);
        this.notifications.add({
          title: `Uninstalling ${g.name}`,
          body: ['The stack and its components are being removed.', outcomeText(outcome)]
            .join(' ')
            .trim(),
          link: { label: 'View applications', route: this.listRoute() },
          type: 'info',
          source: 'system',
          category: 'app-delete',
        });
      } else {
        outcome = await this.appService.deleteApplication(p.id, services);
      }
      this.tell(g.name, outcome);
      this.showModal.set(false);
      this.isDeleting.set(false);
      void this.appService.loadApplications();
      this.deleted.emit();
      this.closed.emit();
      if (!this.askNow()) void this.router.navigate([this.listRoute()]);
    } catch (err) {
      this.deleteError.set(this.messageFrom(err));
      this.isDeleting.set(false);
    }
  }

  private tell(name: string, outcome: RemovalOutcome): void {
    const message = outcomeText(outcome);
    if (message) this.toast.showInfo({ title: `Deleting ${name}`, message, persistent: true });
  }

  private messageFrom(err: unknown): string {
    const e = err as { error?: { message?: string }; message?: string };
    return e?.error?.message ?? e?.message ?? 'Deletion failed.';
  }
}
