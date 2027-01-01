import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FlDialog } from '../../../../ui/overlays/dialog-frame';
import { FlAlert } from '../../../../ui/patterns/alert';
import { FlButton } from '../../../../ui/primitives/button';
import { FlSpinner } from '../../../../ui/primitives/spinner';
import { BackupDestination } from '../../../model/backup.models';
import {
  DestinationForgetPlan,
  forgetReminders,
  useLabel,
} from '../../../model/destination-forget.models';
import { DestinationForgetService } from '../../../service/destination-forget.service';

@Component({
  selector: 'app-forget-destination-dialog',
  imports: [FlDialog, FlAlert, FlButton, FlSpinner, RouterLink],
  template: `
    <fl-dialog
      [title]="blocked() ? dest.name + ' is in use' : 'Remove ' + dest.name + ' from Flui?'"
    >
      @if (plan(); as p) {
        @if (p.usedBy.length) {
          <p>Delete these or give them another destination first. Wait for what is running.</p>
          <ul
            class="m-0 flex max-h-48 list-none flex-col gap-1 overflow-auto rounded-fl-md border border-fl-border px-3 py-2"
            data-testid="forget-used-by"
          >
            @for (use of p.usedBy; track use.kind + use.id) {
              <li class="text-fl-ink">{{ useLabel(use) }}</li>
            }
          </ul>
        } @else if (p.refusal) {
          <p>{{ p.refusal }}</p>
        } @else {
          <p>
            Your files stay in <span class="fl-mono">{{ p.bucket }}</span>. None is deleted.
          </p>
          @if (p.backups > 0) {
            <fl-alert tone="warning" [title]="lost()" data-testid="forget-lost">
              @for (line of reminders(); track line) {
                <span class="block">{{ line }}</span>
              }
            </fl-alert>
            @if (!p.ownBackupOn && !forGood()) {
              <fl-alert
                tone="warning"
                title="Flui's own backup is off"
                data-testid="forget-no-backup"
              >
                If you lose this server, the password goes with it.
                <a
                  alertActions
                  flButton
                  size="sm"
                  routerLink="/management/backup"
                  (click)="ref.close(false)"
                  >Turn it on</a
                >
              </fl-alert>
            }
          }
          @if (p.workspaceBackups > 0) {
            <p class="text-fl-ink-muted" data-testid="forget-workspaces">
              {{ p.workspaceBackups }} of them {{ p.workspaceBackups === 1 ? 'holds' : 'hold' }} the
              files of Workspaces.
            </p>
          }
          @if (p.schedulesRemoved.length) {
            <p class="text-fl-ink-muted" data-testid="forget-schedules">
              Stopped schedules removed too: {{ p.schedulesRemoved.join(', ') }}.
            </p>
          }
          @if (p.backups > 0) {
            <label class="fl-check">
              <input
                type="checkbox"
                data-testid="forget-for-good"
                [checked]="forGood()"
                (change)="forGood.set($any($event.target).checked)"
              />
              <span>Delete their password too</span>
            </label>
            <div class="fl-field">
              <label class="fl-field__label" for="forget-destination-name">
                Type <span class="fl-mono">{{ dest.name }}</span> to confirm
              </label>
              <div class="fl-input fl-input--lg">
                <input
                  id="forget-destination-name"
                  autocomplete="off"
                  spellcheck="false"
                  (input)="typed.set($any($event.target).value)"
                />
              </div>
            </div>
          }
        }
      } @else if (!failed()) {
        <p class="flex items-center gap-2 text-fl-ink-muted">
          <fl-spinner label="Checking what uses it" />
          Checking what uses it…
        </p>
      }
      @if (failed(); as message) {
        <fl-alert tone="error" title="Not removed">{{ message }}</fl-alert>
      }
      <ng-container dialogFooter>
        <button flButton="ghost" type="button" [disabled]="removing()" (click)="ref.close(false)">
          {{ blocked() ? 'Close' : 'Cancel' }}
        </button>
        @if (!blocked()) {
          <button
            flButton="danger"
            type="button"
            data-testid="forget-confirm"
            [disabled]="!ready()"
            (click)="remove()"
          >
            {{ removing() ? 'Removing…' : 'Remove from Flui' }}
          </button>
        }
      </ng-container>
    </fl-dialog>
  `,
})
export class ForgetDestinationDialog implements OnInit {
  protected readonly dest = inject<BackupDestination>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  private readonly forgetting = inject(DestinationForgetService);

  protected readonly plan = signal<DestinationForgetPlan | null>(null);
  protected readonly failed = signal<string | null>(null);
  protected readonly removing = signal(false);
  protected readonly typed = signal('');
  protected readonly forGood = signal(false);
  protected readonly useLabel = useLabel;

  protected readonly blocked = computed(() => !!this.plan()?.refusal);
  protected readonly reminders = computed(() => {
    const plan = this.plan();
    return plan ? forgetReminders(plan.encrypted, this.forGood()) : [];
  });
  protected readonly lost = computed(() => {
    const n = this.plan()?.backups ?? 0;
    const which = `${n} ${n === 1 ? 'backup' : 'backups'}`;
    return this.forGood()
      ? `${which} can never be restored again`
      : `${which} cannot be restored until you connect it again`;
  });
  protected readonly ready = computed(() => {
    const plan = this.plan();
    if (!plan || plan.refusal || this.removing()) return false;
    return plan.backups === 0 || this.typed() === this.dest.name;
  });

  ngOnInit(): void {
    void this.load();
  }

  private async load(): Promise<void> {
    try {
      this.plan.set(await this.forgetting.plan(this.dest.id));
    } catch (err) {
      this.failed.set(messageOf(err, 'Could not check what uses it. Try again.'));
    }
  }

  protected async remove(): Promise<void> {
    if (!this.ready()) return;
    this.removing.set(true);
    this.failed.set(null);
    try {
      await this.forgetting.forget(this.dest.id, this.forGood());
      this.ref.close(true);
    } catch (err) {
      this.failed.set(messageOf(err, 'Try again in a moment.'));
      this.removing.set(false);
      // Something may have started to use it meanwhile.
      await this.load();
    }
  }
}

function messageOf(err: unknown, fallback: string): string {
  return (err as { error?: { message?: string } })?.error?.message ?? fallback;
}
