import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Component, computed, inject, signal } from '@angular/core';
import { ApplicationService } from '../../service/application.service';
import { FlDialog } from '../../../ui/overlays/dialog-frame';
import { FlField } from '../../../ui/patterns/field';
import { FlEmptyState, FlErrorState, FlLoadingState } from '../../../ui/patterns/states';
import { FlButton } from '../../../ui/primitives/button';
import { mayBeGiven } from '../data/apps-to-give';

export interface ChooseAppData {
  readonly clusterId: string;
  readonly given: readonly string[];
}

/** Closes with the application that is to be given a model. */
@Component({
  selector: 'app-choose-app-dialog',
  imports: [FlButton, FlDialog, FlEmptyState, FlErrorState, FlField, FlLoadingState],
  template: `
    <fl-dialog title="Give a model to an application">
      @if (failed()) {
        <fl-error-state title="Could not read the applications" (retry)="load()" />
      } @else if (!read()) {
        <fl-loading-state [rows]="2" />
      } @else if (apps().length) {
        <fl-field label="Application" for="give-to">
          <span class="fl-select-wrap">
            <select id="give-to" class="fl-select" (change)="chosen.set($any($event.target).value)">
              <option value="" [selected]="!chosen()">Choose an application</option>
              @for (app of apps(); track app.id) {
                <option [value]="app.id" [selected]="app.id === chosen()">{{ app.name }}</option>
              }
            </select>
          </span>
        </fl-field>
      } @else {
        <fl-empty-state
          [compact]="true"
          title="No other application here"
          body="Every application of this cluster already has a model, or there is none yet."
        />
      }
      <ng-container dialogFooter>
        <button flButton="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button
          flButton="primary"
          type="button"
          [disabled]="!chosen()"
          (click)="ref.close(chosen())"
          data-testid="go-on"
        >
          Choose its models
        </button>
      </ng-container>
    </fl-dialog>
  `,
})
export class ChooseAppDialog {
  protected readonly ref = inject<DialogRef<string>>(DialogRef);
  private readonly data = inject<ChooseAppData>(DIALOG_DATA);
  private readonly applications = inject(ApplicationService);
  protected readonly read = signal(false);
  protected readonly failed = signal(false);
  protected readonly chosen = signal('');
  protected readonly apps = computed(() =>
    mayBeGiven(this.applications.applicationGroups(), this.data.clusterId, this.data.given),
  );

  constructor() {
    void this.load();
  }

  protected async load(): Promise<void> {
    this.failed.set(false);
    this.read.set(false);
    try {
      await this.applications.loadApplications();
      const isPartial = !this.apps().length && this.applications.unanswered() > 0;
      this.failed.set(isPartial || !!this.applications.errorMessage());
    } catch {
      this.failed.set(true);
    }
    this.read.set(true);
  }
}
