import { DIALOG_DATA, Dialog, DialogRef } from '@angular/cdk/dialog';
import { Component, Injectable, computed, inject, resource, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ApplicationsService } from '../../../core/api/api/applications.service';
import { ApplicationResponseDto } from '../../../core/api/model/applicationResponseDto';
import { MaskModeService } from '../../../core/services/mask-mode.service';
import { ToastService } from '../../../shared/services/toast.service';
import { FlDialog } from '../../../ui/overlays/dialog-frame';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlField } from '../../../ui/patterns/field';
import { FlErrorState, FlLoadingState } from '../../../ui/patterns/states';
import { FlButton } from '../../../ui/primitives/button';
import { ApplicationService } from '../../service/application.service';
import { ProjectsService } from '../../service/projects.service';
import { destinationsOf, isOvertaken, overtakenText, promotionErrorText } from './app-promotion';
import { AppPromotionPreview } from './app-promotion-preview';

export interface PromotionQuestion {
  readonly source: ApplicationResponseDto;
  readonly revisionNumber: number;
}

@Component({
  selector: 'app-promotion-dialog',
  imports: [
    AppPromotionPreview,
    FlAlert,
    FlButton,
    FlDialog,
    FlErrorState,
    FlField,
    FlLoadingState,
  ],
  template: `
    <fl-dialog
      [title]="'Promote revision #' + data.revisionNumber + ' of ' + data.source.name"
      [wide]="true"
    >
      @if (masked()) {
        <fl-alert title="Mask mode is on">
          Names are hidden, so nothing can be promoted. Turn it off to do it.
        </fl-alert>
      } @else {
        <p>Another application runs this exact image, without building it again.</p>
        <fl-field label="Release it on" for="promotion-destination">
          <span class="fl-select-wrap">
            <select
              id="promotion-destination"
              class="fl-select"
              [disabled]="sending()"
              (change)="choose($any($event.target).value)"
            >
              <option value="">Choose an application</option>
              @for (option of options(); track option.id) {
                <option [value]="option.id">{{ option.label }}</option>
              }
            </select>
          </span>
        </fl-field>
        @if (!options().length) {
          <p class="text-fl-body-sm text-fl-ink-muted">
            There is no other application of this kind yet.
          </p>
        }
        @if (interrupted(); as message) {
          <fl-alert tone="warning" title="Nothing changed" data-testid="promotion-interrupted">
            {{ message }}
          </fl-alert>
        }
        @if (preview.error(); as error) {
          <fl-error-state
            title="Could not check it"
            [compact]="true"
            [reason]="wording(error)"
            (retry)="preview.reload()"
          />
        } @else if (preview.isLoading()) {
          <fl-loading-state [rows]="3" />
        } @else if (plan()) {
          <app-promotion-preview [plan]="plan()!" [disabled]="sending()" [(accepted)]="accepted" />
        }
        @if (problem(); as message) {
          <fl-alert tone="error" title="Not promoted">{{ message }}</fl-alert>
        }
      }
      <ng-container dialogFooter>
        <button flButton="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button
          flButton="primary"
          type="button"
          [disabled]="!ready()"
          (click)="promote()"
          data-testid="promote"
        >
          {{ sending() ? 'Starting…' : 'Release' }}
        </button>
      </ng-container>
    </fl-dialog>
  `,
})
export class AppPromotionDialog {
  protected readonly data = inject<PromotionQuestion>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<void>>(DialogRef);
  private readonly api = inject(ApplicationsService);
  private readonly apps = inject(ApplicationService);
  private readonly projects = inject(ProjectsService);
  private readonly toast = inject(ToastService);
  protected readonly masked = inject(MaskModeService).enabled;

  protected readonly wording = (error: Error) => promotionErrorText(error.cause ?? error);
  protected readonly destination = signal('');
  protected readonly accepted = signal(false);
  protected readonly sending = signal(false);
  protected readonly problem = signal<string | null>(null);
  protected readonly interrupted = signal<string | null>(null);

  /** Two applications often share a name across projects, so the project is always said. */
  protected readonly options = computed(() => {
    const projects = new Map(this.projects.projects().map((p) => [p.id, p.name]));
    return destinationsOf(this.data.source, this.apps.applications()).map((app) => {
      const project = projects.get(app.projectId ?? '');
      return { id: app.id, label: project ? `${app.name}, in ${project}` : app.name };
    });
  });

  protected readonly preview = resource({
    params: () => this.destination() || undefined,
    loader: ({ params }) =>
      firstValueFrom(
        this.api.applicationPromotionControllerPreview(
          params,
          this.data.source.id,
          this.data.revisionNumber,
        ),
      ),
  });
  protected readonly plan = computed(() => (this.preview.hasValue() ? this.preview.value() : null));
  protected readonly ready = computed(() => {
    const plan = this.plan();
    return (
      !!plan?.possible &&
      !this.masked() &&
      !this.sending() &&
      !this.preview.isLoading() &&
      (!plan.confirmation || this.accepted())
    );
  });

  constructor() {
    if (!this.projects.projects().length) this.projects.loadProjects();
    if (!this.apps.applications().length) this.apps.loadApplications().catch(() => undefined);
  }

  protected choose(id: string): void {
    this.destination.set(id);
    this.accepted.set(false);
    this.problem.set(null);
    this.interrupted.set(null);
  }

  protected async promote(): Promise<void> {
    const plan = this.plan();
    if (!plan || !this.ready()) return;
    this.sending.set(true);
    this.problem.set(null);
    this.interrupted.set(null);
    try {
      await firstValueFrom(
        this.api.applicationPromotionControllerPromote(plan.to.id, plan.from.id, {
          revisionNumber: this.data.revisionNumber,
          ...(plan.from.version?.digest ? { digest: plan.from.version.digest } : {}),
          ...(plan.confirmation ? { acceptUnknownBuildValues: true } : {}),
        }),
      );
      this.toast.showSuccess({
        title: `Release started on ${plan.to.name}`,
        message: 'Its history says where the version came from.',
      });
      this.ref.close();
    } catch (error) {
      if (isOvertaken(error)) {
        this.interrupted.set(overtakenText(error));
        this.accepted.set(false);
        this.preview.reload();
      } else {
        this.problem.set(promotionErrorText(error));
      }
    } finally {
      this.sending.set(false);
    }
  }
}

@Injectable({ providedIn: 'root' })
export class PromotionDialogService {
  private readonly dialog = inject(Dialog);

  open(question: PromotionQuestion): void {
    this.dialog.open<void, PromotionQuestion>(AppPromotionDialog, {
      data: question,
      backdropClass: 'fl-backdrop',
      ariaModal: true,
      autoFocus: 'dialog',
    });
  }
}
