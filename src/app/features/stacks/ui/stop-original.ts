import { Component, computed, inject, input, output } from '@angular/core';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlDetails } from '../../../ui/patterns/details';
import { LONGEST, stopNotes } from '../data/copy-notes';
import { RealDataPlan, stoppedFor } from '../data/real-data';
import { RealDataDraft } from '../data/real-data-draft';

export const STOP_AND_COPY = 'Stop the original and copy';

/** Files and databases of one moment, at the price of an original that does not answer. Off until a person asks. */
@Component({
  selector: 'app-stop-original',
  imports: [FlAlert, FlDetails],
  template: `
    @if (stop(); as stop) {
      @if (stop.possible) {
        <fieldset data-testid="stop-original">
          <legend class="mb-2 text-fl-body font-medium">
            While the last of the data is copied
          </legend>
          <div class="grid gap-3 md:grid-cols-2">
            <label class="fl-radiocard">
              <input
                type="radio"
                name="stop-original"
                [checked]="!stops()"
                [disabled]="disabled()"
                (change)="leaveRunning()"
                data-testid="stop-no"
              />
              <span class="fl-radiocard__text"
                ><span class="fl-radiocard__title">Leave the original running</span>
                @if (needed(); as names) {
                  <span class="fl-radiocard__desc [overflow-wrap:anywhere]"
                    >{{ names }} will start empty</span
                  >
                }
              </span>
            </label>
            <label class="fl-radiocard">
              <input
                type="radio"
                name="stop-original"
                [checked]="stops()"
                [disabled]="disabled()"
                (change)="draft.setStop(plan(), true)"
                data-testid="stop-yes"
              />
              <span class="fl-radiocard__text"
                ><span class="fl-radiocard__title">Stop the original</span
                ><span class="fl-radiocard__desc [overflow-wrap:anywhere]">{{
                  needed() ? 'Needed to copy ' + needed() : 'Files and databases are of one moment'
                }}</span></span
              >
            </label>
          </div>
        </fieldset>
        @if (stops()) {
          <fl-alert
            tone="error"
            [title]="names() + ' will not answer for about ' + minutes(stop.minutes)"
            data-testid="stop-facts"
          >
            <ul class="flex list-disc flex-col gap-0.5 pl-4">
              @for (line of lines(); track line) {
                <li>{{ line }}</li>
              }
            </ul>
            <fl-details
              label="How it goes"
              about="while the original is stopped"
              [items]="stop.notes"
            />
          </fl-alert>
        } @else if (draft.stopTakenBack()) {
          <p class="m-0 text-fl-body-sm" role="status" data-testid="stop-taken-back">
            What would be copied or stopped has changed: the original is left running.
          </p>
        }
      } @else if (stop.reason && !isOnRows()) {
        <fl-details
          label="Why the original goes on meanwhile"
          [items]="[stop.reason]"
          data-testid="stop-reason"
        />
      }
    }
  `,
  host: { class: 'flex flex-col gap-3 empty:hidden' },
})
export class StopOriginal {
  protected readonly draft = inject(RealDataDraft);
  readonly plan = input.required<RealDataPlan>();
  readonly disabled = input(false);
  readonly changed = output<void>();

  /** Left out by an older API. */
  protected readonly stop = computed(() => this.plan().stop ?? null);
  protected readonly stops = computed(() => this.draft.stops(this.plan()));
  protected readonly names = computed(
    () => this.stop()?.applications.join(', ') || 'What uses this data',
  );

  /** How long it can take is known of any stop: an older API gives its notes no code. */
  protected readonly lines = computed(() => {
    const stop = this.stop()!;
    const { inView, unread } = stopNotes(stop);
    return [
      `After ${this.minutes(stop.mostMinutes)} the copy is thrown away and the original starts again`,
      ...(unread.length ? [LONGEST] : []),
      ...inView.map(({ title }) => title),
    ];
  });

  /** What is not copied unless it stops. */
  protected readonly needed = computed(() => stoppedFor(this.plan()).join(', '));
  /** The row of what needs it says why. */
  protected readonly isOnRows = computed(() =>
    this.plan().choices.some((c) => c.onlyStopped && (c.stopRefused || c.use === 'copy')),
  );

  protected leaveRunning(): void {
    const isNeeded = !!this.needed();
    this.draft.setStop(this.plan(), false);
    if (isNeeded) this.changed.emit();
  }

  protected minutes(count: number): string {
    return `${count} ${count === 1 ? 'minute' : 'minutes'}`;
  }
}
