import { DIALOG_DATA, Dialog, DialogRef } from '@angular/cdk/dialog';
import { Component, Injectable, computed, inject, resource } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ApplicationsService } from '../../../core/api/api/applications.service';
import { FlDialog } from '../../../ui/overlays/dialog-frame';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlLoadingState } from '../../../ui/patterns/states';
import { FlTable } from '../../../ui/patterns/table';
import { FlButton } from '../../../ui/primitives/button';
import { rollbackChanges, variableChanges } from './app-rollback-summary';

export interface RollbackQuestion {
  readonly appId: string;
  readonly revisionNumber: number;
  /** The one that runs now, when it is known. */
  readonly runningId: string | null;
}

@Component({
  selector: 'app-rollback-dialog',
  imports: [FlAlert, FlButton, FlDialog, FlLoadingState, FlTable],
  template: `
    <fl-dialog [title]="'Go back to revision #' + data.revisionNumber">
      @if (revisions.isLoading()) {
        <fl-loading-state [rows]="3" />
      } @else if (!target()) {
        <fl-alert tone="warning" title="What changes could not be read">
          The application is released again with the image, variables, resources and number of
          copies it had then.
        </fl-alert>
      } @else {
        <div class="fl-table-wrap">
          <table flTable density="dense" data-testid="rollback-summary">
            <thead>
              <tr>
                <th scope="col"><span class="fl-sr">What</span></th>
                <th scope="col">Now</th>
                <th scope="col">After</th>
              </tr>
            </thead>
            <tbody>
              @for (change of changes(); track change.what) {
                <tr>
                  <th scope="row">{{ change.what }}</th>
                  <td class="fl-mono">{{ change.now }}</td>
                  <td class="fl-mono">{{ change.after }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        <p class="mt-3">
          Variables go back to the values they had then.
          @if (variables().back.length) {
            Back: <span class="fl-mono">{{ variables().back.join(', ') }}</span>.
          }
          @if (variables().gone.length) {
            Gone: <span class="fl-mono">{{ variables().gone.join(', ') }}</span>.
          }
        </p>
      }
      <p class="mt-3 text-fl-body-sm text-fl-ink-muted">
        Configuration files, the start command, volumes, ports, automatic scaling and the health
        check stay as they are now.
      </p>
      <ng-container dialogFooter>
        <button flButton="ghost" type="button" (click)="ref.close(false)">Cancel</button>
        <button
          flButton="danger"
          type="button"
          [disabled]="revisions.isLoading()"
          (click)="ref.close(true)"
          data-testid="confirm-rollback"
        >
          Roll back
        </button>
      </ng-container>
    </fl-dialog>
  `,
})
export class AppRollbackDialog {
  protected readonly data = inject<RollbackQuestion>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  private readonly api = inject(ApplicationsService);

  protected readonly revisions = resource({
    loader: () =>
      firstValueFrom(this.api.applicationReleasesControllerGetRevisions(this.data.appId)),
  });
  private readonly read = computed(() =>
    this.revisions.hasValue() ? (this.revisions.value() ?? []) : [],
  );
  protected readonly target = computed(
    () => this.read().find((r) => r.revisionNumber === this.data.revisionNumber) ?? null,
  );
  private readonly running = computed(
    () => this.read().find((r) => r.id === this.data.runningId) ?? null,
  );
  protected readonly changes = computed(() => rollbackChanges(this.target()!, this.running()));
  protected readonly variables = computed(() => variableChanges(this.target()!, this.running()));
}

@Injectable({ providedIn: 'root' })
export class RollbackDialogService {
  private readonly dialog = inject(Dialog);

  async ask(question: RollbackQuestion): Promise<boolean> {
    const ref = this.dialog.open<boolean, RollbackQuestion>(AppRollbackDialog, {
      data: question,
      backdropClass: 'fl-backdrop',
      ariaModal: true,
      role: 'alertdialog',
      autoFocus: 'dialog',
    });
    return (await firstValueFrom(ref.closed)) === true;
  }
}
