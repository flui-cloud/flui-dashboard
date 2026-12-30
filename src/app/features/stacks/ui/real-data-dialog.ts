import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Component, computed, inject, resource, signal } from '@angular/core';
import { MaskModeService } from '../../../core/services/mask-mode.service';
import { FlDialog } from '../../../ui/overlays/dialog-frame';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlErrorState, FlLoadingState } from '../../../ui/patterns/states';
import { FlButton } from '../../../ui/primitives/button';
import { Problem, isOutdated, planErrorText, problemOf } from '../data/copy-errors';
import { losesItsData } from '../data/copy-notes';
import type { RealDataPlan } from '../data/real-data';
import { RealDataChoices, RealDataConfirmation, RealDataDraft } from '../data/real-data-draft';
import { RealDataConfirm } from './real-data-confirm';
import { RealDataPlanView } from './real-data-plan';
import { Said } from './said';
import { STOP_AND_COPY } from './stop-original';

/** A copy that is there already, and what is lost of it when the data of the original is copied into it. */
export interface RealDataTarget {
  readonly title: string;
  /** Said only when something is. */
  readonly lost: string;
  readonly confirmLabel: string;
  readonly permanent: boolean;
  /** Left out by an API from before it was told. */
  readonly reachesOriginal?: boolean | null;
  plan(choices: RealDataChoices): Promise<RealDataPlan>;
  take(confirmed: RealDataConfirmation): Promise<void>;
}

/** Throws away the data of a copy and copies that of the original in its place. */
@Component({
  selector: 'app-real-data-dialog',
  imports: [
    FlAlert,
    FlButton,
    FlDialog,
    FlErrorState,
    FlLoadingState,
    RealDataConfirm,
    RealDataPlanView,
    Said,
  ],
  providers: [RealDataDraft],
  template: `
    <fl-dialog [title]="copy.title" [wide]="true">
      <p>{{ loses() ? copy.lost : '' }} Nothing is written in the original.</p>
      @if (masked()) {
        <fl-alert title="Mask mode is on">
          Names are hidden, so this cannot be confirmed. Turn it off to go on.
        </fl-alert>
      } @else if (found.error()) {
        <fl-error-state
          title="Could not check it"
          [compact]="true"
          [reason]="wording(found.error())"
          (retry)="found.reload()"
        />
      } @else if (!plan()) {
        <fl-loading-state [rows]="5" />
      } @else {
        @let shown = plan()!;
        @if (shown.refused.length) {
          <fl-alert tone="error" title="Its data cannot be copied" data-testid="real-refused">
            @for (refused of shown.refused; track $index) {
              <app-said
                [of]="refused.component + (refused.field ? ', ' + refused.field : '')"
                [text]="refused.reason"
              />
            }
          </fl-alert>
        }
        <app-real-data-plan
          [plan]="shown"
          [there]="true"
          [permanent]="copy.permanent"
          [reachesOriginal]="copy.permanent ? copy.reachesOriginal : false"
          [disabled]="working()"
          (changed)="found.reload()"
        />
        @if (!shown.refused.length) {
          <app-real-data-confirm
            [plan]="shown"
            [there]="true"
            [disabled]="working()"
            (changed)="found.reload()"
          />
        }
      }
      @if (problem(); as wrong) {
        <fl-alert tone="error" [title]="wrong.title">{{ wrong.text }}</fl-alert>
      }
      <ng-container dialogFooter>
        <button flButton="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button
          flButton="danger"
          type="button"
          [disabled]="!confirmed() || found.isLoading() || working()"
          (click)="take()"
          data-testid="take-real-data"
        >
          {{ working() ? 'Starting…' : stops() ? stopLabel : copy.confirmLabel }}
        </button>
      </ng-container>
    </fl-dialog>
  `,
})
export class RealDataDialog {
  protected readonly ref = inject<DialogRef<void>>(DialogRef);
  protected readonly copy = inject<RealDataTarget>(DIALOG_DATA);
  private readonly draft = inject(RealDataDraft);
  protected readonly masked = inject(MaskModeService).enabled;

  protected readonly found = resource({
    params: () => (this.masked() ? undefined : {}),
    loader: () =>
      this.draft.plan(
        (choices) => this.copy.plan(choices),
        (plan) => plan,
      ),
  });
  protected readonly plan = computed(() => (this.found.hasValue() ? this.found.value() : null));
  protected readonly loses = computed(() => !!this.plan() && losesItsData(this.plan()!));
  protected readonly confirmed = computed(
    () => !this.masked() && this.draft.confirmation(this.plan()),
  );
  protected readonly stops = computed(() => this.draft.stops(this.plan()));
  protected readonly stopLabel = STOP_AND_COPY;
  protected readonly working = signal(false);
  protected readonly problem = signal<Problem | null>(null);

  protected wording(error: Error | undefined): string {
    return planErrorText(error?.cause ?? error, 'copy-data');
  }

  protected async take(): Promise<void> {
    const confirmed = this.confirmed();
    if (!confirmed || this.working()) return;
    this.working.set(true);
    this.problem.set(null);
    try {
      await this.copy.take(confirmed);
      this.ref.close();
    } catch (error) {
      this.problem.set(problemOf(error, 'copy-data', 'Its data was not changed'));
      this.draft.forget();
      if (isOutdated(error)) this.found.reload();
    } finally {
      this.working.set(false);
    }
  }
}
