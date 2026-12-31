import { Component, computed, inject, input, output, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { InfrastructureClustersService } from '../../../core/api/api/infrastructureClusters.service';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlButton } from '../../../ui/primitives/button';

const STEP_GB = 10;

@Component({
  selector: 'app-shared-disk-growth',
  imports: [FlAlert, FlButton],
  host: { class: 'block' },
  template: `
    <div class="fl-row">
      <span class="fl-num">{{ sizeGb() }} GB</span>
      @if (!open()) {
        <button flButton size="sm" type="button" data-testid="disk-grow" (click)="start()">
          Enlarge
        </button>
      }
    </div>
    @if (open()) {
      <div class="mt-2 flex flex-col gap-2">
        <div class="fl-row">
          <label for="shared-disk-size">New size</label>
          <div class="fl-input w-24">
            <input
              id="shared-disk-size"
              type="number"
              [min]="smallest()"
              [value]="target()"
              [disabled]="busy()"
              (input)="target.set(+$any($event.target).value)"
            />
          </div>
          <span>GB</span>
          <button
            flButton="primary"
            size="sm"
            type="button"
            [disabled]="busy() || !valid()"
            data-testid="disk-grow-confirm"
            (click)="grow()"
          >
            {{ busy() ? 'Enlarging…' : 'Enlarge' }}
          </button>
          <button
            flButton="ghost"
            size="sm"
            type="button"
            [disabled]="busy()"
            (click)="open.set(false)"
          >
            Cancel
          </button>
        </div>
        <span class="text-fl-caption text-fl-ink-muted">
          Apps keep running. A larger disk may cost more, and it cannot be made smaller again.
        </span>
      </div>
    }
    @if (problem(); as text) {
      <fl-alert class="mt-2" tone="warning" title="The disk is not ready to use in full">{{
        text
      }}</fl-alert>
    }
  `,
})
export class SharedDiskGrowthComponent {
  private readonly api = inject(InfrastructureClustersService);

  readonly clusterId = input.required<string>();
  readonly sizeGb = input.required<number>();
  readonly grown = output<void>();

  protected readonly open = signal(false);
  protected readonly busy = signal(false);
  protected readonly problem = signal<string | null>(null);
  protected readonly target = signal(0);
  /** After a growth the server did not pick up, the same size is worth asking for again. */
  private readonly unfinished = signal(false);
  protected readonly smallest = computed(() => this.sizeGb() + (this.unfinished() ? 0 : 1));
  protected readonly valid = computed(
    () => Number.isInteger(this.target()) && this.target() >= this.smallest(),
  );

  protected start(): void {
    this.target.set(this.sizeGb() + (this.unfinished() ? 0 : STEP_GB));
    this.open.set(true);
  }

  protected async grow(): Promise<void> {
    if (!this.valid()) return;
    this.busy.set(true);
    this.problem.set(null);
    try {
      const operation = (await firstValueFrom(
        this.api.clustersControllerExpandSharedVolume(this.clusterId(), {
          targetSizeGb: this.target(),
        }),
      )) as { metadata?: { fsResizeWarning?: string } } | null;
      const left = !!operation?.metadata?.fsResizeWarning;
      this.unfinished.set(left);
      if (left) {
        this.problem.set(
          'The provider enlarged it, but the server does not use the new space yet. Enlarge it again to the same size to finish.',
        );
      }
      this.open.set(false);
      this.grown.emit();
    } catch (error) {
      const said = (error as { error?: { message?: string } }).error?.message;
      this.problem.set(said ?? 'It could not be enlarged. Try again in a moment.');
    } finally {
      this.busy.set(false);
    }
  }
}
