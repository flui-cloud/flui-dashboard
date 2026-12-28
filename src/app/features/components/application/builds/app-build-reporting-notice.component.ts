import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ApplicationsService } from '../../../../core/api/api/applications.service';
import { BuildReportingDto } from '../../../../core/api/model/buildReportingDto';
import { BuildReportingRepairDto } from '../../../../core/api/model/buildReportingRepairDto';
import { ConfirmService } from '../../../../ui/overlays/confirm';
import { FlAlert } from '../../../../ui/patterns/alert';
import { FlButton } from '../../../../ui/primitives/button';

const namesOf = (apps: readonly { name: string }[]): string => apps.map((a) => a.name).join(', ');

/** Shown only when something is wrong. An API that does not check it answers with an error, and nothing is said. */
@Component({
  selector: 'app-build-reporting-notice',
  imports: [FlAlert, FlButton],
  host: { class: 'fl-stack empty:hidden' },
  template: `
    @if (view(); as v) {
      @if (v.connectionProblem) {
        <fl-alert tone="warning" title="Flui cannot read the repository">
          {{ v.connectionProblem }} Finished builds are kept and not released until then.
        </fl-alert>
      } @else if (v.needsRepair) {
        <fl-alert tone="warning" title="Some builds cannot report back">
          {{ sharing() }} share one build secret, and some expect a different one.
          @if (!readOnly()) {
            <button
              alertActions
              flButton
              size="sm"
              type="button"
              data-testid="repair-builds"
              [disabled]="repairing()"
              (click)="repair()"
            >
              {{ repairing() ? 'Repairing…' : 'Repair' }}
            </button>
          }
        </fl-alert>
      }
    }
    @if (error(); as message) {
      <fl-alert tone="error" title="The repair did not go through">{{ message }}</fl-alert>
    }
    @if (done(); as text) {
      <fl-alert title="Repair finished">{{ text }}</fl-alert>
    }
  `,
})
export class AppBuildReportingNoticeComponent {
  private readonly api = inject(ApplicationsService);
  private readonly confirm = inject(ConfirmService);

  readonly appId = input.required<string>();
  readonly readOnly = input(false);

  protected readonly view = signal<BuildReportingDto | null>(null);
  protected readonly repairing = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly done = signal<string | null>(null);

  protected readonly sharing = computed(() => {
    const v = this.view();
    if (!v) return '';
    const more = v.hiddenApplications ? ` and ${v.hiddenApplications} more` : '';
    return `${namesOf(v.applications)}${more}`;
  });

  constructor() {
    effect(() => {
      const id = this.appId();
      untracked(() => void this.load(id));
    });
  }

  protected async repair(): Promise<void> {
    const v = this.view();
    if (!v) return;
    const agreed = await this.confirm.confirm({
      title: 'Replace the shared build secret?',
      body: `The secret changes on ${v.repository} and in Flui. Nothing is built or released. If another Flui installation deploys from this repository, its builds stop reporting back until it is repaired there too.`,
      confirmLabel: 'Repair',
    });
    if (!agreed) return;
    this.repairing.set(true);
    this.error.set(null);
    this.done.set(null);
    try {
      const answer = await firstValueFrom(
        this.api.buildReportingControllerRepair(this.appId(), {}),
      );
      this.done.set(repairText(answer));
      await this.load(this.appId());
    } catch (error) {
      const said = (error as { error?: { message?: unknown } } | null)?.error?.message;
      this.error.set(typeof said === 'string' ? said : 'Try again in a moment.');
    } finally {
      this.repairing.set(false);
    }
  }

  private async load(id: string): Promise<void> {
    const view = await firstValueFrom(this.api.buildReportingControllerView(id)).catch(() => null);
    if (id === this.appId()) this.view.set(view);
  }
}

function repairText({ repaired, skipped }: BuildReportingRepairDto): string {
  if (!repaired.length && !skipped.length) return 'There was nothing left to repair.';
  return [
    repaired.length ? `Repaired: ${namesOf(repaired)}.` : '',
    skipped.length ? `Deploy ${namesOf(skipped)} again to get a separate secret.` : '',
  ]
    .filter(Boolean)
    .join(' ');
}
