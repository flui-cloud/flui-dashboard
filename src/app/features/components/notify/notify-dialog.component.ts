import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Component, OnInit, inject, signal } from '@angular/core';
import { NotificationAboutDto } from '../../../core/api/model/notificationAboutDto';
import { NotifyChoicesService, NotifyLevel } from '../../../core/services/notify-choices.service';
import { FlDialog } from '../../../ui/overlays/dialog-frame';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlSegmented } from '../../../ui/patterns/filter-bar';
import { FlLoadingState } from '../../../ui/patterns/states';
import { FlButton } from '../../../ui/primitives/button';
import { NotifySubject } from './notify-dialog.service';

const SAYS: Record<Exclude<NotifyLevel, 'usual'>, string> = {
  all: 'Finished work too.',
  important: 'Only what waits for you or went wrong.',
  nothing: 'Nothing rings. Your Inbox keeps it.',
};

/** Being told more or less about one application, or about everything in its project. */
@Component({
  selector: 'app-notify-dialog',
  imports: [FlAlert, FlButton, FlDialog, FlLoadingState, FlSegmented],
  template: `
    <fl-dialog title="Notifications">
      @if (problem(); as said) {
        <fl-alert tone="error" title="That did not work" data-testid="notify-problem">{{
          said
        }}</fl-alert>
      }
      @if (rows(); as rows) {
        @for (row of rows; track row.id) {
          <section class="fl-notify" [attr.data-testid]="'notify-' + row.about">
            <h3 class="fl-notify__name">
              {{ row.name }}
              <span class="fl-notify__kind">{{
                row.about === 'project' ? 'Whole project' : 'This app'
              }}</span>
            </h3>
            <fl-segmented
              [label]="'What to be told about ' + row.name"
              [options]="levels"
              [value]="row.level ?? 'usual'"
              (valueChange)="choose(row, $event)"
            />
            <p class="fl-notify__says">{{ says(row) }}</p>
          </section>
        }
      } @else if (!problem()) {
        <fl-loading-state [rows]="2" />
      }
      <button dialogFooter flButton="primary" type="button" (click)="ref.close()">Done</button>
    </fl-dialog>
  `,
})
export class NotifyDialog implements OnInit {
  private readonly choices = inject(NotifyChoicesService);
  private readonly subject = inject<NotifySubject>(DIALOG_DATA);
  protected readonly ref = inject(DialogRef);

  protected readonly rows = signal<NotificationAboutDto[] | null>(null);
  protected readonly problem = signal<string | null>(null);
  protected readonly levels: readonly { value: NotifyLevel; label: string }[] = [
    { value: 'usual', label: 'Usual' },
    { value: 'all', label: 'All' },
    { value: 'important', label: 'Important' },
    { value: 'nothing', label: 'Nothing' },
  ];
  private saving: Promise<void> = Promise.resolve();
  private left = 0;
  private failed = false;

  ngOnInit(): void {
    void this.read();
  }

  protected says(row: NotificationAboutDto): string {
    if (row.level) return SAYS[row.level];
    return row.about === 'application' && (this.rows()?.length ?? 0) > 1
      ? 'As for its project.'
      : 'As chosen on each of your devices.';
  }

  /** Shown at once; one after the other, so the last press is the one that stays. */
  protected choose(row: NotificationAboutDto, value: string): void {
    const level = value as NotifyLevel;
    this.problem.set(null);
    this.rows.update(
      (all) =>
        all?.map((r) =>
          r.id === row.id ? { ...r, level: level === 'usual' ? undefined : level } : r,
        ) ?? null,
    );
    this.left++;
    this.saving = this.saving.then(async () => {
      try {
        await this.choices.choose(row.about, row.id, level);
      } catch {
        this.failed = true;
      }
      if (--this.left || !this.failed) return;
      this.failed = false;
      await this.read();
      this.problem.set('Not everything was saved. Check your connection and try again.');
    });
  }

  private async read(): Promise<void> {
    try {
      this.rows.set(await this.choices.about(this.subject.about, this.subject.id));
    } catch (error) {
      this.problem.set(
        (error as { status?: number }).status === 404
          ? 'It is no longer in Flui.'
          : 'Flui did not answer. Close this and try again.',
      );
    }
  }
}
