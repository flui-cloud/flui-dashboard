import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Component, computed, inject, resource, signal } from '@angular/core';
import { ToastService } from '../../../shared/services/toast.service';
import { FlDialog } from '../../../ui/overlays/dialog-frame';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlDetails } from '../../../ui/patterns/details';
import { FlField } from '../../../ui/patterns/field';
import { FlErrorState, FlLoadingState } from '../../../ui/patterns/states';
import { FlButton } from '../../../ui/primitives/button';
import { CopiesService } from '../data/copies.service';
import {
  DefaultsDraft,
  defaultsDraftOf,
  defaultsFrom,
  defaultsLines,
  sameDefaults,
} from '../data/instance-defaults';
import { OPEN_REACHES, isUnfinished } from '../data/instance-network';
import { durationText, lifetimes } from '../data/instance-view';
import { stackErrorText } from '../data/stack-errors';
import type { InstanceDefaults } from '../data/stacks.service';
import type { StackPageStore } from '../data/stack-page.store';
import { NetworkEditor } from './network-editor';

const LONGEST_USUAL = 336;

@Component({
  selector: 'app-instance-defaults-dialog',
  imports: [
    FlAlert,
    FlButton,
    FlDialog,
    FlErrorState,
    FlField,
    FlLoadingState,
    NetworkEditor,
    FlDetails,
  ],
  template: `
    <fl-dialog title="New instances start with" [wide]="true">
      @if (start.isLoading()) {
        <fl-loading-state [rows]="3" />
      } @else if (unread(); as reason) {
        <fl-error-state
          title="Could not load what they start with"
          [compact]="true"
          [reason]="reason"
          (retry)="start.reload()"
        />
      } @else {
        @if (overtaken(); as now) {
          <fl-alert
            tone="warning"
            title="Somebody changed this while it was open here"
            data-testid="defaults-overtaken"
          >
            <p>Nothing was saved. The stack says now:</p>
            <ul class="mt-1 flex list-disc flex-col gap-1 pl-4 [overflow-wrap:anywhere]">
              @for (line of now; track line) {
                <li>{{ line }}</li>
              }
            </ul>
            <button alertActions flButton size="sm" type="button" (click)="start.reload()">
              Load it
            </button>
          </fl-alert>
        }
        <p>For those made from now on, of pull requests too.</p>
        <fl-field label="They last" for="default-hours">
          <span class="fl-select-wrap">
            <select
              id="default-hours"
              class="fl-select"
              [disabled]="saving()"
              (change)="set({ hours: +$any($event.target).value || null })"
            >
              <option value="" [selected]="!draft().hours">As usual</option>
              @for (hours of hourOptions(); track hours) {
                <option [value]="hours" [selected]="hours === draft().hours">
                  {{ duration(hours) }}
                </option>
              }
            </select>
          </span>
        </fl-field>
        <app-network-editor
          [draft]="draft().network"
          usual="As usual: the internet, but not for pull requests"
          [hint]="reachesAll() ? openReaches : undefined"
          (draftChange)="set({ network: $event })"
          [disabled]="saving()"
        />
        @if (mayOpen()) {
          <label class="fl-check items-start">
            <input
              type="checkbox"
              [checked]="draft().opens"
              [disabled]="saving()"
              (change)="set({ opens: $any($event.target).checked })"
              data-testid="default-without-sign-in"
            />
            <span>Anybody with its address can open one without signing in</span>
          </label>
        }
        <fl-details
          label="Not for all of them"
          about="what these settings leave out"
          [items]="exceptions"
        />
        @if (problem(); as message) {
          <fl-alert tone="error" title="Not saved">{{ message }}</fl-alert>
        }
      }
      <ng-container dialogFooter>
        <button flButton="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button
          flButton="primary"
          type="button"
          [disabled]="!ready()"
          (click)="save()"
          data-testid="save-defaults"
        >
          {{ saving() ? 'Saving…' : 'Save' }}
        </button>
      </ng-container>
    </fl-dialog>
  `,
})
export class InstanceDefaultsDialog {
  protected readonly ref = inject<DialogRef<void>>(DialogRef);
  private readonly store = inject<StackPageStore>(DIALOG_DATA);
  private readonly copies = inject(CopiesService);
  private readonly toast = inject(ToastService);
  private readonly said = signal<InstanceDefaults | null>(null);

  protected readonly draft = signal<DefaultsDraft>(defaultsDraftOf(null));
  protected readonly saving = signal(false);
  protected readonly problem = signal<string | null>(null);
  /** What the stack says once somebody else changed it: saving would undo that. */
  protected readonly overtaken = signal<readonly string[] | null>(null);
  /** A plan is the only thing that tells the limits of a project. Without one the API still refuses. */
  protected readonly start = resource({
    loader: async () => {
      const stack = await this.store.readAgain();
      const limits = await this.copies.planInstance(stack, {}).then(
        (plan) => plan.limits,
        () => null,
      );
      this.said.set(stack.instanceDefaults);
      this.draft.set(defaultsDraftOf(stack.instanceDefaults));
      this.overtaken.set(null);
      this.problem.set(null);
      return { limits };
    },
  });
  protected readonly unread = computed(() => {
    const error = this.start.error();
    return error ? stackErrorText(error.cause ?? error, { doing: 'read' }) : null;
  });
  private readonly known = computed(() =>
    this.start.hasValue() ? this.start.value().limits : null,
  );
  protected readonly hourOptions = computed(() =>
    lifetimes(
      this.known()?.maxHours ?? LONGEST_USUAL,
      ...(this.said()?.hours ? [this.said()!.hours!] : []),
    ),
  );
  protected readonly openReaches = OPEN_REACHES;
  protected readonly reachesAll = computed(() => ['', 'open'].includes(this.draft().network.mode));
  protected readonly exceptions = [
    'One with real data stays closed and asks for a sign-in.',
    'One that shares applications with this stack asks for a sign-in.',
  ];
  protected readonly mayOpen = computed(
    () => this.known()?.openAddresses === true || this.said()?.signIn === false,
  );
  protected readonly ready = computed(
    () =>
      !this.saving() &&
      !this.start.isLoading() &&
      !this.unread() &&
      !this.overtaken() &&
      !isUnfinished(this.draft().network),
  );
  protected readonly duration = durationText;

  protected set(said: Partial<DefaultsDraft>): void {
    this.draft.update((draft) => ({ ...draft, ...said }));
    this.problem.set(null);
  }

  protected async save(): Promise<void> {
    if (!this.ready()) return;
    this.saving.set(true);
    this.problem.set(null);
    try {
      const { instanceDefaults: now } = await this.store.readAgain();
      if (!sameDefaults(now, this.said())) {
        this.overtaken.set(defaultsLines(now));
        return;
      }
      await this.store.setInstanceDefaults(defaultsFrom(now, this.draft()));
      this.toast.showSuccess('Saved for the next instances');
      this.ref.close();
    } catch (error) {
      this.problem.set(stackErrorText(error));
    } finally {
      this.saving.set(false);
    }
  }
}
