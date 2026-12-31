import { Component, computed, inject, input } from '@angular/core';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlButton } from '../../../ui/primitives/button';
import { NetworkSpeedTestService } from './network-speed-test.service';
import { showMegabits } from './network-speed.logic';

@Component({
  selector: 'app-network-speed-test',
  imports: [FlAlert, FlButton],
  host: { class: 'flex flex-col gap-4 border-t border-fl-border pt-5' },
  template: `
    @if (running(); as now) {
      <div
        role="status"
        class="flex flex-wrap items-baseline justify-between gap-4"
        data-testid="speed-running"
      >
        <span>{{ now.way }}</span>
        <span class="text-2xl font-semibold fl-num">{{ now.speed }}</span>
      </div>
    } @else if (last()) {
      @for (way of ways(); track way.name) {
        <div class="flex flex-col gap-1.5" data-testid="speed-result">
          <div class="flex justify-between gap-4">
            <span>{{ way.name }}</span>
            <b class="font-semibold fl-num">{{ way.speed }}</b>
          </div>
          <div class="h-2 overflow-hidden rounded bg-fl-border">
            <div class="h-full bg-fl-accent" [style.width.%]="way.part"></div>
          </div>
        </div>
      }
    }
    @if (problem(); as why) {
      <fl-alert tone="warning" title="The test did not finish">{{ why }}</fl-alert>
    }
    <div class="flex flex-wrap items-center gap-x-4 gap-y-3">
      <button
        flButton="primary"
        type="button"
        data-testid="speed-start"
        [disabled]="tests.busy() || tests.rests() || none()"
        (click)="tests.start(link())"
      >
        {{ tests.busy() ? 'Testing…' : last() ? 'Test again' : 'Test speed' }}
      </button>
      <span class="text-fl-ink-muted">{{ note() }}</span>
    </div>
  `,
})
export class NetworkSpeedTestComponent {
  readonly link = input.required<string>();
  readonly from = input.required<string>();
  readonly to = input.required<string>();

  protected readonly tests = inject(NetworkSpeedTestService);

  protected readonly last = computed(() =>
    this.tests.tests()?.last.find((test) => test.link === this.link()),
  );

  protected readonly running = computed(() => {
    const now = this.tests.tests()?.running;
    if (now?.link !== this.link()) return null;
    const back = now.back !== null;
    const speed = back ? now.back : now.forth;
    return {
      way: back ? `${this.to()} to ${this.from()}` : `${this.from()} to ${this.to()}`,
      speed: speed === null ? 'Starting…' : showMegabits(speed),
    };
  });

  protected readonly ways = computed(() => {
    const { forth = null, back = null } = this.last() ?? {};
    const most = Math.max(forth ?? 0, back ?? 0);
    return [
      { name: `${this.from()} to ${this.to()}`, value: forth },
      { name: `${this.to()} to ${this.from()}`, value: back },
    ]
      .filter(({ value }) => value !== null)
      .map(({ name, value }) => ({
        name,
        speed: showMegabits(value!),
        part: (value! / most) * 100,
      }));
  });

  protected readonly problem = computed(
    () => this.tests.refused() ?? (this.running() ? null : (this.last()?.problem ?? null)),
  );

  protected readonly none = computed(() => this.tests.tests()?.leftToday === 0);

  protected readonly note = computed(() => {
    const tests = this.tests.tests();
    if (tests?.running && tests.running.link !== this.link())
      return 'Another link is being tested.';
    if (this.none()) return 'No more tests today.';
    if (this.tests.rests()) return 'Ready again in a minute.';
    return this.tests.cluster()
      ? 'Moves up to 200 MB.'
      : 'Moves up to 200 MB. Your provider may charge for it.';
  });
}
