import { Component, computed, input, signal } from '@angular/core';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlButton } from '../../../ui/primitives/button';
import { FlStatus } from '../../../ui/primitives/status';
import { DataOfInstance, dataSteps } from '../data/instance-data-view';
import { moment } from '../data/instance-view';

const SHOWN = 8;

/** What Flui ran on the data of an instance, what it left out, and what it keeps of it. */
@Component({
  selector: 'app-instance-data',
  imports: [FlButton, FlPanel, FlStatus],
  template: `
    <fl-panel title="Data" [flush]="true" data-testid="instance-data">
      <ul class="divide-y divide-fl-border-subtle text-fl-body">
        @if (data().savedAt; as at) {
          <li class="px-4 py-2.5" data-testid="data-saved">
            All its data was saved on {{ on(at) }}
          </li>
        }
        @for (note of data().notes; track $index) {
          <li class="px-4 py-2.5 text-fl-ink-muted" data-testid="data-note">{{ note }}</li>
        }
        @if (earlier(); as count) {
          <li class="px-4 py-1.5">
            <button flButton="ghost" size="sm" type="button" (click)="all.set(true)">
              Show {{ count }} earlier
            </button>
          </li>
        }
        @for (step of shown(); track step.key) {
          <li class="flex flex-col gap-1.5 px-4 py-2.5" data-testid="data-step">
            <span class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <span class="min-w-0 break-words">
                <span class="font-medium">{{ step.label }}</span>
                <span class="ml-2 text-fl-ink-muted">{{ step.component }}</span>
              </span>
              <span class="flex items-baseline gap-3">
                <span class="fl-num text-fl-body-sm text-fl-ink-muted">{{ step.time }}</span>
                <fl-status [tone]="step.tone" [label]="step.state" />
              </span>
            </span>
            @if (step.reason) {
              <span class="text-fl-body-sm">{{ step.reason }}</span>
            }
            @if (step.log) {
              <details class="text-fl-body-sm" [open]="step.tells">
                <summary class="cursor-pointer text-fl-ink-muted">
                  {{ step.tells ? 'What came along' : 'What it printed' }}
                </summary>
                <pre
                  class="fl-mono m-0 mt-1.5 max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-fl-md border border-fl-border bg-fl-surface-subtle p-3"
                  tabindex="0"
                  data-testid="data-log"
                  >{{ step.log }}</pre>
              </details>
            }
          </li>
        }
      </ul>
    </fl-panel>
  `,
  host: { class: 'block' },
})
export class InstanceData {
  readonly data = input.required<DataOfInstance>();
  protected readonly all = signal(false);
  private readonly steps = computed(() => dataSteps(this.data()));
  protected readonly earlier = computed(() =>
    this.all() ? 0 : Math.max(0, this.steps().length - SHOWN),
  );
  protected readonly shown = computed(() => this.steps().slice(this.earlier()));
  protected readonly on = moment;
}
