import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { EMPTY, catchError, exhaustMap, switchMap, timer } from 'rxjs';
import { SimulationCommand, SimulationService } from '../../../core/services/simulation.service';
import { INSTALL_FLUI_URL } from '../../../core/utils/install-flui';
import { FlButton } from '../../../ui/primitives/button';
import { FlStatus } from '../../../ui/primitives/status';

const READ_EVERY_MS = 5_000;

/** Says that nothing here is real, and holds the two things a simulation adds. */
@Component({
  selector: 'app-simulation-banner',
  imports: [FlButton, FlStatus],
  template: `
    @if (simulation.active) {
      <div
        role="status"
        class="fl-row flex-wrap border-b border-fl-border bg-fl-surface px-4 py-1.5 text-fl-body-sm"
        data-testid="simulation-banner"
      >
        <fl-status [tone]="waiting() ? 'warning' : 'neutral'" label="Simulated" />
        <span class="text-fl-ink-secondary" data-testid="simulation-line">{{ line() }}</span>
        <button
          flButton
          size="sm"
          type="button"
          [disabled]="busy()"
          (click)="run(load() ? 'load/off' : 'load/on')"
          data-testid="simulation-load"
        >
          {{ load() ? 'Back to normal traffic' : 'Simulate more visitors' }}
        </button>
        <button
          flButton="ghost"
          size="sm"
          type="button"
          [disabled]="busy()"
          (click)="reset()"
          data-testid="simulation-reset"
        >
          {{ resetting() ? 'Starting again…' : 'Start again' }}
        </button>
        <a flButton="ghost" size="sm" [href]="installUrl" target="_blank" rel="noopener">
          Install Flui
        </a>
      </div>
    }
  `,
})
export class SimulationBannerComponent implements OnInit {
  protected readonly simulation = inject(SimulationService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly installUrl = INSTALL_FLUI_URL;
  protected readonly busy = signal(false);
  protected readonly resetting = signal(false);

  protected readonly load = computed(() => this.simulation.state()?.load === true);
  protected readonly waiting = computed(() => this.simulation.state()?.waiting.length ?? 0);
  protected readonly line = computed(() => {
    if (!this.load()) return 'No server, network or price here is real.';
    const waiting = this.waiting();
    if (!waiting) return 'More visitors are simulated, and every copy has a server to run on.';
    return `More visitors are simulated. ${waiting} ${waiting === 1 ? 'copy waits' : 'copies wait'} for a server with room.`;
  });

  ngOnInit(): void {
    if (!this.simulation.active) return;
    timer(0, READ_EVERY_MS)
      .pipe(
        exhaustMap(() => this.simulation.read().pipe(catchError(() => EMPTY))),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }

  protected run(command: SimulationCommand): void {
    this.busy.set(true);
    this.simulation
      .run(command)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: () => this.busy.set(false), error: () => this.busy.set(false) });
  }

  protected reset(): void {
    this.busy.set(true);
    this.resetting.set(true);
    this.simulation
      .run('reset')
      .pipe(switchMap(() => this.simulation.open()))
      .subscribe({
        next: () => this.reload(),
        error: () => {
          this.busy.set(false);
          this.resetting.set(false);
        },
      });
  }

  protected reload(): void {
    globalThis.location.assign('/');
  }
}
