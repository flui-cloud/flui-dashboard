import { Dialog } from '@angular/cdk/dialog';
import { Component, computed, effect, inject, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PermissionService } from '../../../core/services/permission.service';
import { ToastService } from '../../../shared/services/toast.service';
import { accessOf } from '../../model/app-access';
import { ApplicationService } from '../../service/application.service';
import { ConfirmService } from '../../../ui/overlays/confirm';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlDetails } from '../../../ui/patterns/details';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlEmptyState, FlErrorState, FlLoadingState } from '../../../ui/patterns/states';
import { FlButton } from '../../../ui/primitives/button';
import { AppModelsStore } from '../data/app-models.store';
import { AppModelsForm } from './app-models-form';
import { AppModelsMonth } from './app-models-month';
import { NewKeyDialog } from './new-key-dialog';

@Component({
  selector: 'app-models-tab',
  imports: [
    AppModelsForm,
    AppModelsMonth,
    FlAlert,
    FlButton,
    FlDetails,
    FlEmptyState,
    FlErrorState,
    FlLoadingState,
    FlPanel,
    RouterLink,
  ],
  providers: [AppModelsStore],
  host: { class: 'fl-stack' },
  template: `
    @if (store.error(); as reason) {
      <fl-panel>
        <fl-error-state title="Could not read its models" [reason]="reason" (retry)="open()" />
      </fl-panel>
    } @else if (!store.read()) {
      <fl-panel><fl-loading-state [rows]="5" /></fl-panel>
    } @else {
      @if (store.access(); as access) {
        @if (store.unreachable()) {
          <fl-alert tone="error" title="It cannot reach its models" data-testid="unreachable">
            What takes its questions there did not install.
            <button
              alertActions
              flButton
              size="sm"
              type="button"
              [disabled]="!store.maySave()"
              (click)="save()"
              data-testid="try-again"
            >
              Try again
            </button>
          </fl-alert>
        } @else if (access.state === 'waiting') {
          @if (access.reason) {
            <fl-alert tone="warning" title="Not ready yet" data-testid="waiting">
              {{ access.reason }}
            </fl-alert>
          } @else {
            <fl-alert title="Being prepared" data-testid="waiting">
              A few minutes the first time on a cluster. Then restart the application to use them.
            </fl-alert>
          }
        } @else if (access.reason) {
          <fl-alert
            [tone]="access.state === 'failed' ? 'error' : 'warning'"
            [title]="
              access.state === 'failed'
                ? 'It cannot use its models'
                : 'Some of its models do not answer any more'
            "
            data-testid="trouble"
          >
            <fl-details label="Why">{{ access.reason }}</fl-details>
          </fl-alert>
        }
      }
      <div class="grid items-start gap-5 xl:grid-cols-2">
        <fl-panel title="Models it may use">
          @if (!store.mayManage()) {
            @if (store.access(); as access) {
              <ul class="flex flex-col gap-1.5" data-testid="given">
                @for (model of access.models; track model) {
                  <li class="break-all">{{ model }}</li>
                }
              </ul>
            } @else {
              <fl-empty-state
                [compact]="true"
                title="It has no model"
                body="Whoever manages the integrations of Flui can give it one."
              />
            }
          } @else if (store.choices().length) {
            <app-models-form (save)="save()" (takeAway)="takeAway()" />
          } @else {
            <fl-empty-state
              [compact]="true"
              title="No model to give yet"
              body="Connect an account of a provider, or install a model server on this cluster."
            >
              <a flButton="primary" routerLink="/apps/models">Connect an account</a>
              <a flButton routerLink="/apps/catalog">Open the catalog</a>
            </fl-empty-state>
          }
        </fl-panel>

        @if (store.access(); as access) {
          <div class="flex flex-col gap-5">
            <app-models-month [access]="access" [use]="store.use()" />
            @if (access.setIn; as place) {
              <fl-panel title="Written by hand in the application" data-testid="set-in">
                <div class="flex flex-col items-start gap-3">
                  <p class="text-fl-body-sm">{{ place }}</p>
                  @if (store.mayManage()) {
                    <button
                      flButton
                      type="button"
                      [disabled]="store.busy() || access.state !== 'ready'"
                      (click)="newKey()"
                      data-testid="new-key"
                    >
                      Make a new key to paste
                    </button>
                  }
                </div>
              </fl-panel>
            } @else {
              <fl-panel title="Where the application reads them">
                @if (store.mayManage()) {
                  <button
                    panelActions
                    flButton
                    size="sm"
                    type="button"
                    [disabled]="store.busy() || access.state !== 'ready'"
                    (click)="replaceKey()"
                    data-testid="replace-key"
                  >
                    Replace the key
                  </button>
                }
                <dl class="flex flex-col divide-y divide-fl-border-subtle text-fl-body-sm">
                  @for (variable of variables(); track variable.name) {
                    <div class="flex flex-wrap justify-between gap-x-3 py-2">
                      <dt class="fl-mono break-all">{{ variable.name }}</dt>
                      <dd class="text-fl-ink-muted">{{ variable.carries }}</dd>
                    </div>
                  }
                </dl>
                <p class="pt-2 text-fl-caption text-fl-ink-muted">
                  Flui writes them. The application reads them when it starts.
                </p>
              </fl-panel>
            }
          </div>
        }
      </div>
    }
  `,
})
export class AppModelsTab {
  protected readonly store = inject(AppModelsStore);
  private readonly applications = inject(ApplicationService);
  private readonly permissions = inject(PermissionService);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);
  private readonly dialog = inject(Dialog);

  private readonly app = computed(() => this.applications.selectedApplication());
  private readonly appId = computed(() => this.app()?.id ?? null);
  protected readonly variables = computed(() => {
    const { address, key, model } = this.store.access()?.variables ?? {};
    return [
      { name: address, carries: 'Address' },
      { name: key, carries: 'Key, only for these models' },
      { name: model, carries: 'The model it asks first' },
    ].filter((variable) => !!variable.name);
  });

  constructor() {
    effect(() => {
      if (this.appId() && this.permissions.loaded()) untracked(() => this.open());
    });
  }

  protected open(): void {
    const app = this.app();
    if (!app) return;
    const { id, clusterId } = app;
    void this.store.open({ id, clusterId, readOnly: !!accessOf(app)?.readOnly });
  }

  protected async save(): Promise<void> {
    const done = await this.store.save();
    if (done === 'restarted') this.toast.showSuccess('Saved. The application is starting again');
    else if (done === 'saved') this.toast.showSuccess('Saved');
  }

  protected async takeAway(): Promise<void> {
    const isSure = await this.confirm.confirm({
      title: 'Take its models away?',
      body: 'Its key stops working at once, and the variables Flui wrote are removed. The application keeps running without a model.',
      confirmLabel: 'Take them away',
      destructive: true,
    });
    if (isSure && (await this.store.takeAway())) this.toast.showSuccess('Its models are gone');
  }

  protected async replaceKey(): Promise<void> {
    const isSure = await this.confirm.confirm({
      title: 'Replace its key?',
      body: 'The key it has now stops working. The application starts again to read the new one.',
      confirmLabel: 'Replace and restart',
    });
    const done = isSure && (await this.store.replaceKey());
    if (done === 'restarted') {
      this.toast.showSuccess('The key is replaced. The application is starting again');
    } else if (done === 'preparing') {
      this.toast.showWarning({
        title: 'The new key is not ready yet',
        message: 'Restart the application when it is: the key it has now stops working.',
      });
    }
  }

  protected newKey(): void {
    this.dialog.open(NewKeyDialog, { data: this.store });
  }
}
