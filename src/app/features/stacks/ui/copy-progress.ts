import { Component, computed, input } from '@angular/core';
import { FlPanel } from '../../../ui/patterns/panel';

@Component({
  selector: 'app-copy-progress',
  imports: [FlPanel],
  template: `
    <fl-panel [title]="title()">
      <span
        class="fl-bar"
        role="progressbar"
        aria-valuemin="0"
        aria-valuemax="100"
        [attr.aria-label]="title()"
        [attr.aria-valuenow]="progress()"
        ><span [style.width.%]="progress()"></span
      ></span>
      <p class="mt-2 text-fl-body-sm" data-testid="copy-progress">
        {{ line() }}
      </p>
      @if (note(); as text) {
        <p class="mt-1 text-fl-body-sm text-fl-ink-muted">{{ text }}</p>
      }
      @if (trouble(); as text) {
        <p class="mt-1 text-fl-body-sm">{{ text }} Flui is trying again.</p>
      }
    </fl-panel>
  `,
})
export class CopyProgress {
  readonly title = input.required<string>();
  readonly progress = input.required<number>();
  readonly waitingFor = input<readonly string[]>([]);
  readonly trouble = input<string | null>(null);
  readonly note = input<string | null>(null);

  /** It counts applications that run, so while data is copied it says nothing yet. */
  protected readonly line = computed(() => {
    const waits = this.waitingFor();
    return [
      this.progress() || !waits.length ? `${this.progress()}%` : null,
      waits.length ? `Waiting for: ${waits.join(', ')}` : null,
    ]
      .filter((part) => part !== null)
      .join(' · ');
  });
}
