import { Component, computed, inject, input } from '@angular/core';
import { FlAlert } from '../../../ui/patterns/alert';
import type { RealDataPlan } from '../data/real-data';
import { RealDataDraft } from '../data/real-data-draft';

export const STOP_AND_COPY = 'Stop the original and copy';

/** Files and databases of one moment, at the price of an original that does not answer. Off until a person asks. */
@Component({
  selector: 'app-stop-original',
  imports: [FlAlert],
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
                (change)="draft.setStop(plan(), false)"
                data-testid="stop-no"
              />
              <span class="fl-radiocard__text"
                ><span class="fl-radiocard__title">Leave the original running</span
                ><span class="fl-radiocard__desc">Nothing of it stops.</span></span
              >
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
                ><span class="fl-radiocard__desc [overflow-wrap:anywhere]"
                  >Files and databases are of one moment. Its applications do not answer
                  meanwhile.</span
                ></span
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
            <span class="flex flex-col gap-1.5 [overflow-wrap:anywhere]">
              @for (note of stop.notes; track $index) {
                <span>{{ note }}</span>
              }
            </span>
          </fl-alert>
        } @else if (draft.stopTakenBack()) {
          <p class="m-0 text-fl-body-sm" role="status" data-testid="stop-taken-back">
            What is copied or what would stop has changed, so the original is left running. Choose
            again if you want to stop it.
          </p>
        }
      } @else if (stop.reason) {
        <p
          class="m-0 text-fl-body-sm text-fl-ink-muted [overflow-wrap:anywhere]"
          data-testid="stop-reason"
        >
          The original goes on running. {{ stop.reason }}
        </p>
      }
    }
  `,
  host: { class: 'flex flex-col gap-3 empty:hidden' },
})
export class StopOriginal {
  protected readonly draft = inject(RealDataDraft);
  readonly plan = input.required<RealDataPlan>();
  readonly disabled = input(false);

  /** Left out by an older API. */
  protected readonly stop = computed(() => this.plan().stop ?? null);
  protected readonly stops = computed(() => this.draft.stops(this.plan()));
  protected readonly names = computed(
    () => this.stop()?.applications.join(', ') || 'What uses this data',
  );

  protected minutes(count: number): string {
    return `${count} ${count === 1 ? 'minute' : 'minutes'}`;
  }
}
