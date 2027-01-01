import { Dialog } from '@angular/cdk/dialog';
import { Component, effect, inject, untracked } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { PermissionService } from '../../../core/services/permission.service';
import { ToastService } from '../../../shared/services/toast.service';
import { ConfirmService } from '../../../ui/overlays/confirm';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlPageHeader } from '../../../ui/patterns/page-header';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlEmptyState, FlErrorState, FlLoadingState } from '../../../ui/patterns/states';
import { FlButton } from '../../../ui/primitives/button';
import type { ModelSource } from '../data/models.service';
import { ClusterModelsStore } from '../data/cluster-models.store';
import { AccountDialog, EditedAccount } from '../ui/account-dialog';
import { ChooseAppData, ChooseAppDialog } from '../ui/choose-app-dialog';
import { AppsUsingModels } from '../ui/apps-using-models';
import { ModelSources } from '../ui/model-sources';

@Component({
  selector: 'app-models-page',
  imports: [
    AppsUsingModels,
    FlAlert,
    FlButton,
    FlEmptyState,
    FlErrorState,
    FlLoadingState,
    FlPageHeader,
    FlPanel,
    ModelSources,
    RouterLink,
  ],
  providers: [ClusterModelsStore],
  template: `
    <div class="fl-page">
      <fl-page-header title="Models for applications">
        @if (store.clusters().length > 1) {
          <span headerMeta class="fl-select-wrap">
            <select
              class="fl-select"
              aria-label="Cluster"
              (change)="store.choose($any($event.target).value)"
            >
              @for (cluster of store.clusters(); track cluster.id) {
                <option [value]="cluster.id" [selected]="cluster.id === store.cluster()?.id">
                  {{ cluster.name }}
                </option>
              }
            </select>
          </span>
        } @else if (store.cluster(); as cluster) {
          <span headerMeta>{{ cluster.name }}</span>
        }
        <ng-container headerActions>
          @if (store.models(); as models) {
            <button
              [flButton]="models.sources.length ? 'secondary' : 'primary'"
              type="button"
              (click)="connect()"
              data-testid="connect-account"
            >
              Connect an account
            </button>
            @if (models.sources.length) {
              <button flButton="primary" type="button" (click)="give()" data-testid="give-model">
                Give a model to an application
              </button>
            }
          }
        </ng-container>
      </fl-page-header>

      @if (!permissions.loaded()) {
        <fl-panel><fl-loading-state [rows]="5" /></fl-panel>
      } @else if (!mayManage()) {
        <fl-panel>
          <fl-empty-state
            title="Not for this account"
            body="Whoever manages the integrations of Flui decides which models applications use."
          />
        </fl-panel>
      } @else if (store.error() && !store.models()) {
        <fl-panel>
          <fl-error-state
            title="Could not load the models"
            [reason]="store.error()"
            (retry)="store.open()"
          />
        </fl-panel>
      } @else if (store.clustersRead() && !store.cluster()) {
        <fl-panel>
          <fl-empty-state title="No cluster yet" body="Applications use models from a cluster.">
            <a flButton routerLink="/cluster">Open the clusters</a>
          </fl-empty-state>
        </fl-panel>
      } @else if (store.models(); as models) {
        @if (models.gateway === 'starting') {
          <fl-alert title="Being prepared">A few minutes the first time on a cluster.</fl-alert>
        } @else if (models.gateway === 'failed') {
          <fl-alert tone="error" title="Applications cannot reach the models of this cluster">
            Open one of the applications below to try again.
          </fl-alert>
        }
        <app-model-sources [models]="models" (edit)="edit($event)" (connect)="connect()" />
        <app-apps-using-models
          [models]="models"
          [busy]="store.busy()"
          (removeGateway)="removeGateway()"
        />
      } @else {
        <fl-panel><fl-loading-state [rows]="5" /></fl-panel>
      }
    </div>
  `,
})
export class ModelsPage {
  protected readonly store = inject(ClusterModelsStore);
  protected readonly permissions = inject(PermissionService);
  private readonly dialog = inject(Dialog);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);

  constructor() {
    effect(() => {
      if (this.permissions.loaded() && this.mayManage()) untracked(() => void this.store.open());
    });
  }

  protected mayManage(): boolean {
    return this.permissions.isAdmin() || this.permissions.can('integration:manage');
  }

  protected async connect(): Promise<void> {
    await this.changeAccount(null, 'The account is connected');
  }

  protected async edit(source: ModelSource): Promise<void> {
    await this.changeAccount(
      { id: source.connectionId!, label: source.label, country: source.country ?? null },
      'Saved',
    );
  }

  protected async give(): Promise<void> {
    const chosen = this.dialog.open<string, ChooseAppData>(ChooseAppDialog, {
      data: {
        clusterId: this.store.cluster()!.id!,
        given: this.store.models()!.applications.map((access) => access.applicationId),
      },
    });
    const id = await firstValueFrom(chosen.closed);
    if (id) await this.router.navigate(['/apps/applications', id, 'models']);
  }

  protected async removeGateway(): Promise<void> {
    const isSure = await this.confirm.confirm({
      title: 'Remove what reaches the models?',
      body: 'Its count of what each application used is deleted with it. Giving a model to an application installs it again.',
      confirmLabel: 'Remove',
      destructive: true,
    });
    if (!isSure) return;
    const problem = await this.store.removeGateway();
    if (problem) this.toast.showError({ title: 'Not removed', message: problem });
    else this.toast.showSuccess('It is being removed');
  }

  private async changeAccount(data: EditedAccount | null, said: string): Promise<void> {
    const dialog = this.dialog.open<boolean>(AccountDialog, { data });
    if (!(await firstValueFrom(dialog.closed))) return;
    this.toast.showSuccess(said);
    await this.store.load();
  }
}
