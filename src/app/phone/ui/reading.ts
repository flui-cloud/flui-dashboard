import { Component, computed, effect, input, signal } from '@angular/core';
import { Point, Usual, lastValue, lately, sayAgo, usualOf } from '../model/usual';
import { PhoneChart } from './chart';

export interface Reading {
  readonly id: string;
  readonly label: string;
  readonly points: readonly Point[];
  readonly say: (value: number) => string;
  /** The top of the scale, for what is a share of a whole. */
  readonly top?: number;
  /** Above usual is said only from here up. */
  readonly from?: number;
  readonly high: string;
}

/** A big number, how it got there, and what to switch it to. */
@Component({
  selector: 'app-reading',
  imports: [PhoneChart],
  host: { style: 'display: block; flex: none' },
  template: `
    @if (shown(); as r) {
      <div style="padding: 12px 24px 0">
        <div class="fa-figure fa-figure--huge" [class.fa-warn]="r.high" data-testid="figure">
          {{ r.number }}
        </div>
        <div class="fa-muted" data-testid="note">{{ r.note }}</div>
      </div>
      <app-phone-chart
        style="margin-top: 12px"
        [points]="r.points"
        [usual]="r.usual"
        [top]="r.top"
        [readable]="true"
        [label]="label() + ', ' + r.label"
        [saying]="r.number + ', ' + r.note"
        [(picked)]="picked"
      />
      @if (readings().length > 1) {
        <div class="fa-segments" role="group" [attr.aria-label]="label()">
          @for (one of readings(); track one.id) {
            <button
              type="button"
              class="fa-segment"
              [attr.aria-pressed]="one.id === r.id"
              (click)="chosen.set(one.id)"
              [attr.data-testid]="'measure-' + one.id"
            >
              {{ one.label }}
            </button>
          }
        </div>
      }
    }
  `,
})
export class PhoneReading {
  readonly readings = input.required<readonly Reading[]>();
  readonly label = input.required<string>();
  /** How much of what was measured is drawn. */
  readonly span = input<number | undefined>(undefined);

  protected readonly chosen = signal<string | null>(null);
  protected readonly picked = signal<number | null>(null);

  protected readonly shown = computed(() => {
    const reading = this.readings().find((r) => r.id === this.chosen()) ?? this.readings()[0];
    if (!reading) return null;
    const points = lately(reading.points, Date.now(), this.span());
    const usual: Usual | null = usualOf(reading.points);
    const at = points[this.picked() ?? points.length - 1];
    const value = this.picked() === null ? lastValue(points) : (at?.value ?? null);
    const when = at ? sayAgo(at.at) : 'now';
    const high =
      value !== null && !!usual && value > usual.high * 1.5 && value >= (reading.from ?? 0);
    return {
      id: reading.id,
      label: reading.label,
      points,
      usual,
      top: reading.top ?? null,
      high,
      number: value === null ? '–' : reading.say(value),
      note: `${value === null ? 'Nothing measured' : noteOf(high, usual, reading.high)}, ${when}`,
    };
  });

  constructor() {
    effect(() => {
      this.chosen();
      this.picked.set(null);
    });
  }
}

function noteOf(high: boolean, usual: Usual | null, says: string): string {
  if (high) return says;
  return usual ? 'Normal' : 'Measured';
}
