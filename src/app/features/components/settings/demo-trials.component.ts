import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Observable } from 'rxjs';
import { PermissionService } from '../../../core/services/permission.service';
import { ConfirmService } from '../../../ui/overlays/confirm';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlField } from '../../../ui/patterns/field';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlLoadingState } from '../../../ui/patterns/states';
import { FlTable } from '../../../ui/patterns/table';
import { FlButton } from '../../../ui/primitives/button';
import { FlSpinner } from '../../../ui/primitives/spinner';
import { FlStatus, StatusTone } from '../../../ui/primitives/status';
import {
  SandboxTrial,
  SandboxTrialsService,
  TrialInvitation,
} from '../../service/sandbox-trials.service';

const day = (iso: string | null): string => (iso ? iso.slice(0, 10) : '—');

const isPast = (iso: string | null | undefined): boolean => !iso || Date.parse(iso) <= Date.now();

export function trialTime(t: SandboxTrial): string {
  if (t.closedAt) return `Ended ${day(t.endedAt)}, deleted ${day(t.closedAt)}`;
  if (t.state === 'ended') {
    return isPast(t.graceEndsAt)
      ? `Ended ${day(t.endsAt)}, being deleted`
      : `Ended ${day(t.endsAt)}, kept until ${day(t.graceEndsAt)}`;
  }
  if (t.state === 'waitlisted') return 'Invited when a space is free';
  if (t.invitationEndsAt) {
    return isPast(t.invitationEndsAt)
      ? `Invitation expired ${day(t.invitationEndsAt)}`
      : `Space kept until ${day(t.invitationEndsAt)}`;
  }
  if (!t.startedAt) return `${t.days} days from the first deploy`;
  return `${t.daysLeft} ${t.daysLeft === 1 ? 'day' : 'days'} left, until ${day(t.endsAt)}`;
}

export function trialTone(t: SandboxTrial): StatusTone {
  if (t.closedAt) return 'neutral';
  if (t.suspendedAt || t.state === 'ended') return 'warning';
  if (t.state === 'active') return t.daysLeft <= 7 ? 'warning' : 'success';
  return 'neutral';
}

const STATE_LABEL: Record<SandboxTrial['state'], string> = {
  waitlisted: 'Waiting list',
  invited: 'Invited',
  waiting: 'Not started',
  active: 'Active',
  ended: 'Ended',
};

@Component({
  selector: 'app-demo-trials',
  imports: [
    ReactiveFormsModule,
    FlAlert,
    FlField,
    FlPanel,
    FlLoadingState,
    FlTable,
    FlButton,
    FlSpinner,
    FlStatus,
  ],
  host: { class: 'fl-stack' },
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    @if (error()) {
      <fl-alert tone="error" title="Trials">{{ error() }}</fl-alert>
    }
    @if (notice(); as n) {
      <fl-alert [tone]="n.tone" title="Trials" data-testid="trials-notice">{{ n.text }}</fl-alert>
    }

    @if (trials(); as list) {
      <fl-panel
        title="Trials"
        [count]="list.length"
        [flush]="list.length > 0"
        data-testid="demo-trials"
      >
        @if (canChange()) {
          <button
            panelActions
            flButton
            size="sm"
            type="button"
            data-testid="invite-open"
            (click)="openInvite()"
            [disabled]="busy()"
          >
            Invite
          </button>
        }
        @if (list.length === 0) {
          <p class="m-0 text-fl-body-sm text-fl-ink-muted" data-testid="no-trials">
            No trials yet. A guest gets one when they first sign in; the days start at their first
            deploy.
          </p>
        } @else {
          <div class="fl-table-wrap">
            <table flTable density="dense">
              <thead>
                <tr>
                  <th scope="col">Person</th>
                  <th scope="col">State</th>
                  <th scope="col">Time</th>
                  <th scope="col">Space</th>
                  <th scope="col">Last seen</th>
                  @if (canChange()) {
                    <th scope="col" class="is-fit"><span class="fl-sr">Actions</span></th>
                  }
                </tr>
              </thead>
              <tbody>
                @for (t of list; track t.id) {
                  <tr [attr.data-trial]="t.email ?? t.id">
                    <td class="whitespace-normal">
                      <span class="flex flex-col gap-0.5">
                        <span class="font-medium">{{ t.email ?? 'No address' }}</span>
                        @if (t.cohort === 'early') {
                          <span class="text-fl-caption text-fl-ink-muted">Early user</span>
                        }
                        @if (t.note) {
                          <span class="text-fl-caption text-fl-ink-muted">{{ t.note }}</span>
                        }
                      </span>
                    </td>
                    <td><fl-status [tone]="tone(t)" [label]="stateLabel(t)" /></td>
                    <td class="whitespace-normal">
                      <span class="flex flex-col gap-0.5">
                        <span>{{ time(t) }}</span>
                        @if (t.endNotice === 'pending') {
                          <span class="text-fl-caption text-fl-ink-muted" data-testid="end-pending">
                            The end could not be mailed. The deletion does not wait for it.
                          </span>
                        }
                        @if (t.suspendedAt && t.suspendedReason) {
                          <span
                            class="text-fl-caption text-fl-ink-muted"
                            data-testid="suspended-reason"
                          >
                            {{ t.suspendedReason }}
                          </span>
                        }
                      </span>
                    </td>
                    <td class="fl-mono">{{ t.area ?? '—' }}</td>
                    <td>{{ day(t.lastSeenAt) }}</td>
                    @if (canChange()) {
                      <td class="is-fit">
                        <span class="flex items-center gap-1">
                          @if (canInviteAgain(t)) {
                            <button
                              flButton
                              size="sm"
                              type="button"
                              [attr.aria-label]="'Invite ' + t.email"
                              (click)="inviteAgain(t)"
                              [disabled]="busy()"
                            >
                              Invite
                            </button>
                          } @else if (!t.closedAt) {
                            <button
                              flButton
                              size="sm"
                              type="button"
                              [attr.aria-label]="'More time for ' + (t.email ?? t.id)"
                              (click)="openExtend(t)"
                              [disabled]="busy()"
                            >
                              More time
                            </button>
                          }
                          @if (t.suspendedAt && !t.closedAt) {
                            <button
                              flButton
                              size="sm"
                              type="button"
                              [attr.aria-label]="'Resume the trial of ' + (t.email ?? t.id)"
                              (click)="resume(t)"
                              [disabled]="busy()"
                            >
                              Resume
                            </button>
                          } @else if (t.state === 'active' || t.state === 'waiting') {
                            <button
                              flButton="ghost"
                              size="sm"
                              type="button"
                              [attr.aria-label]="'Suspend the trial of ' + (t.email ?? t.id)"
                              (click)="openSuspend(t)"
                              [disabled]="busy()"
                            >
                              Suspend
                            </button>
                          }
                          @if (t.state !== 'ended') {
                            <button
                              flButton="ghost"
                              size="sm"
                              type="button"
                              [attr.aria-label]="'End the trial of ' + (t.email ?? t.id)"
                              (click)="confirmEnd(t)"
                              [disabled]="busy()"
                            >
                              End
                            </button>
                          }
                        </span>
                      </td>
                    }
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      </fl-panel>

      @if (inviting()) {
        <fl-panel title="Invite to a trial">
          <form [formGroup]="inviteForm" (ngSubmit)="invite()" class="flex flex-col gap-4">
            <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <fl-field
                label="Email"
                for="trial-invite-email"
                hint="The person signs in with this address, through any provider."
              >
                <div class="fl-input fl-input--lg">
                  <input id="trial-invite-email" type="email" formControlName="email" />
                </div>
              </fl-field>
              <fl-field
                label="Days"
                for="trial-invite-days"
                hint="Leave empty for the standard or early length."
              >
                <div class="fl-input fl-input--lg">
                  <input id="trial-invite-days" type="number" min="1" formControlName="days" />
                </div>
              </fl-field>
              <fl-field label="Note" for="trial-invite-note">
                <div class="fl-input fl-input--lg">
                  <input id="trial-invite-note" formControlName="note" />
                </div>
              </fl-field>
            </div>
            <label class="fl-check items-start">
              <input type="checkbox" formControlName="early" />
              <span class="text-fl-ink-secondary">One of the first users: the early length.</span>
            </label>
            <div class="flex justify-end gap-2">
              <button flButton="ghost" type="button" (click)="inviting.set(false)">Cancel</button>
              <button flButton="primary" type="submit" [disabled]="busy() || inviteForm.invalid">
                @if (busy()) {
                  <fl-spinner label="Inviting" />
                }
                Invite
              </button>
            </div>
          </form>
        </fl-panel>
      }

      @if (suspending(); as t) {
        <fl-panel [title]="'Suspend ' + (t.email ?? 'this guest')">
          <form [formGroup]="suspendForm" (ngSubmit)="suspend()" class="flex flex-col gap-4">
            <p class="m-0 text-fl-body-sm text-fl-ink-muted">
              The applications stop and the guest can change nothing until you resume the trial. Its
              days keep running.
            </p>
            <fl-field label="Reason" for="trial-suspend-reason" hint="The guest reads it.">
              <div class="fl-input fl-input--lg">
                <input id="trial-suspend-reason" formControlName="reason" />
              </div>
            </fl-field>
            <div class="flex justify-end gap-2">
              <button flButton="ghost" type="button" (click)="suspending.set(null)">Cancel</button>
              <button flButton="primary" type="submit" [disabled]="busy() || suspendForm.invalid">
                @if (busy()) {
                  <fl-spinner label="Suspending" />
                }
                Suspend
              </button>
            </div>
          </form>
        </fl-panel>
      }

      @if (extending(); as t) {
        <fl-panel [title]="'More time for ' + (t.email ?? 'this guest')">
          <form [formGroup]="extendForm" (ngSubmit)="extend()" class="flex flex-col gap-4">
            <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <fl-field
                label="Days to add"
                for="trial-extend-days"
                hint="From the end, or from today if it has passed."
              >
                <div class="fl-input fl-input--lg">
                  <input id="trial-extend-days" type="number" min="1" formControlName="days" />
                </div>
              </fl-field>
              <fl-field label="Or a new end" for="trial-extend-until">
                <div class="fl-input fl-input--lg">
                  <input id="trial-extend-until" type="date" formControlName="until" />
                </div>
              </fl-field>
              <fl-field label="Note" for="trial-extend-note">
                <div class="fl-input fl-input--lg">
                  <input id="trial-extend-note" formControlName="note" />
                </div>
              </fl-field>
            </div>
            @if (t.state === 'ended') {
              <p class="m-0 text-fl-body-sm text-fl-ink-muted">
                The trial becomes active again and the applications its end stopped start.
              </p>
            }
            <div class="flex justify-end gap-2">
              <button flButton="ghost" type="button" (click)="extending.set(null)">Cancel</button>
              <button flButton="primary" type="submit" [disabled]="busy() || !extendReady()">
                @if (busy()) {
                  <fl-spinner label="Saving" />
                }
                Save
              </button>
            </div>
          </form>
        </fl-panel>
      }
    } @else if (!error()) {
      <fl-panel title="Trials">
        <fl-loading-state />
      </fl-panel>
    }
  `,
})
export class DemoTrialsComponent implements OnInit {
  private readonly service = inject(SandboxTrialsService);
  private readonly perms = inject(PermissionService);
  private readonly fb = inject(FormBuilder);
  private readonly confirmService = inject(ConfirmService);

  readonly trials = signal<SandboxTrial[] | null>(null);
  readonly error = signal<string | null>(null);
  readonly notice = signal<{ tone: 'info' | 'warning'; text: string } | null>(null);
  readonly busy = signal(false);
  readonly inviting = signal(false);
  readonly extending = signal<SandboxTrial | null>(null);
  readonly suspending = signal<SandboxTrial | null>(null);

  readonly canChange = computed(() => this.perms.can('sandbox:trials'));

  readonly inviteForm = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    days: [null as number | null, [Validators.min(1)]],
    note: [''],
    early: [false],
  });

  readonly extendForm = this.fb.nonNullable.group({
    days: [null as number | null, [Validators.min(1)]],
    until: [''],
    note: [''],
  });

  readonly suspendForm = this.fb.nonNullable.group({
    reason: ['', [Validators.required, Validators.pattern(/\S/)]],
  });

  protected readonly day = day;
  protected readonly time = trialTime;
  protected readonly tone = trialTone;
  protected stateLabel(t: SandboxTrial): string {
    if (t.suspendedAt && !t.closedAt) return 'Suspended';
    return STATE_LABEL[t.state] ?? t.state;
  }

  ngOnInit(): void {
    this.load();
  }

  openInvite(): void {
    this.notice.set(null);
    this.extending.set(null);
    this.suspending.set(null);
    this.inviteForm.reset({ email: '', days: null, note: '', early: false });
    this.inviting.set(true);
  }

  openExtend(t: SandboxTrial): void {
    this.notice.set(null);
    this.inviting.set(false);
    this.suspending.set(null);
    this.extendForm.reset({ days: null, until: '', note: '' });
    this.extending.set(t);
  }

  openSuspend(t: SandboxTrial): void {
    this.notice.set(null);
    this.inviting.set(false);
    this.extending.set(null);
    this.suspendForm.reset({ reason: '' });
    this.suspending.set(t);
  }

  protected canInviteAgain(t: SandboxTrial): boolean {
    if (!t.email) return false;
    return t.state === 'waitlisted' || (!!t.invitationEndsAt && isPast(t.invitationEndsAt));
  }

  inviteAgain(t: SandboxTrial): void {
    if (t.email) this.sendInvitation({ email: t.email });
  }

  suspend(): void {
    const t = this.suspending();
    if (!t || this.suspendForm.invalid) return;
    this.run(
      this.service.suspend(t.id, this.suspendForm.getRawValue().reason.trim()),
      () => this.suspending.set(null),
      'The trial could not be suspended.',
    );
  }

  resume(t: SandboxTrial): void {
    this.run(this.service.resume(t.id), () => undefined, 'The trial could not be resumed.');
  }

  extendReady(): boolean {
    const { days, until } = this.extendForm.getRawValue();
    return this.extendForm.valid && (!!days || !!until);
  }

  invite(): void {
    if (this.inviteForm.invalid) return;
    const { email, days, note, early } = this.inviteForm.getRawValue();
    this.sendInvitation({
      email: email.trim(),
      early: early || undefined,
      days: days ?? undefined,
      note: note.trim() || undefined,
    });
  }

  private sendInvitation(input: TrialInvitation): void {
    this.run(
      this.service.invite(input),
      (result) => {
        this.inviting.set(false);
        this.notice.set(
          result.mailed
            ? { tone: 'info', text: `Invitation mailed to ${input.email}.` }
            : {
                tone: 'warning',
                text: `The invitation stands, but no mail could be sent. Tell ${input.email} to sign in with this address.`,
              },
        );
      },
      'The invitation could not be made.',
    );
  }

  extend(): void {
    const t = this.extending();
    if (!t || !this.extendReady()) return;
    const { days, until, note } = this.extendForm.getRawValue();
    this.run(
      this.service.extend(t.id, {
        days: until ? undefined : (days ?? undefined),
        until: until || undefined,
        note: note.trim() || undefined,
      }),
      () => this.extending.set(null),
      'The trial could not be extended.',
    );
  }

  async confirmEnd(t: SandboxTrial): Promise<void> {
    const ok = await this.confirmService.confirm({
      title: 'End this trial',
      body:
        `${t.email ?? 'This guest'}: the applications stop now, the keys are revoked and ` +
        `the space is deleted after the grace period, if there is one. The person is mailed.`,
      confirmLabel: 'End trial',
      destructive: true,
    });
    if (!ok) return;
    this.run(this.service.end(t.id), () => undefined, 'The trial could not be ended.');
  }

  private run<T>(call: Observable<T>, done: (value: T) => void, failure: string): void {
    this.busy.set(true);
    this.error.set(null);
    call.subscribe({
      next: (value) => {
        this.busy.set(false);
        done(value);
        this.load();
      },
      error: (err) => {
        this.busy.set(false);
        this.error.set(err?.error?.message ?? failure);
      },
    });
  }

  private load(): void {
    this.service.list().subscribe({
      next: (list) => this.trials.set(list),
      error: (err) => this.error.set(err?.error?.message ?? 'The trials could not be read.'),
    });
  }
}
