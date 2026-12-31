import { Component, computed, input, output } from '@angular/core';
import { showMs, spots } from './network-speed.logic';
import { NetworkLink, NetworkPlace } from './network-speed.models';

const PILLS = 6;

function shown(ms: number | null | undefined): string {
  if (ms === undefined) return '…';
  return ms === null ? 'No answer' : `${showMs(ms)} ms`;
}

@Component({
  selector: 'app-network-map',
  styleUrl: './network-map.component.css',
  template: `
    <div
      class="map"
      [class.map--pair]="places().length < 3"
      [class.map--tall]="places().length > 3"
    >
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        @for (w of wires(); track w.id) {
          <line
            [attr.x1]="w.a.x"
            [attr.y1]="w.a.y"
            [attr.x2]="w.b.x"
            [attr.y2]="w.b.y"
            [class.on]="w.id === picked()"
            vector-effect="non-scaling-stroke"
          />
        }
      </svg>
      @if (moving()) {
        @for (w of wires(); track w.id) {
          @if (w.ms !== null) {
            <span
              class="dot"
              aria-hidden="true"
              [style.--x1]="w.a.x + '%'"
              [style.--y1]="w.a.y + '%'"
              [style.--x2]="w.b.x + '%'"
              [style.--y2]="w.b.y + '%'"
              [style.animation-duration]="1 + w.ms * 0.05 + 's'"
            ></span>
          }
        }
      }
      @for (p of placed(); track p.place.id) {
        <div class="place" [style.left.%]="p.at.x" [style.top.%]="p.at.y">
          <b>{{ p.place.name }}</b>
          <span>{{ where()(p.place) }}</span>
        </div>
      }
      @if (onLines()) {
        @for (w of wires(); track w.id) {
          <button
            type="button"
            class="wire"
            [style.left.%]="(w.a.x + w.b.x) / 2"
            [style.top.%]="(w.a.y + w.b.y) / 2"
            [attr.aria-pressed]="w.id === picked()"
            [attr.aria-label]="w.label"
            [attr.data-testid]="'link-' + w.id"
            (click)="pick.emit(w.id)"
          >
            {{ w.shown }}
          </button>
        }
      }
    </div>
    @if (!onLines()) {
      <div class="list">
        @for (w of wires(); track w.id) {
          <button
            type="button"
            class="row"
            [attr.aria-pressed]="w.id === picked()"
            [attr.data-testid]="'link-' + w.id"
            (click)="pick.emit(w.id)"
          >
            <span>{{ w.label }}</span><b>{{ w.shown }}</b>
          </button>
        }
      </div>
    }
  `,
})
export class NetworkMapComponent {
  readonly places = input.required<NetworkPlace[]>();
  readonly links = input.required<NetworkLink[]>();
  readonly times = input.required<Record<string, number | null | undefined>>();
  readonly where = input.required<(place: NetworkPlace) => string>();
  readonly picked = input<string | null>(null);
  readonly moving = input(false);
  readonly pick = output<string>();

  /** Beyond this the numbers would cover one another, so they go in a list. */
  protected readonly onLines = computed(() => this.links().length <= PILLS);

  protected readonly placed = computed(() => {
    const at = spots(this.places().length);
    return this.places().map((place, i) => ({ place, at: at[i] }));
  });

  protected readonly wires = computed(() => {
    const byId = new Map(this.placed().map((p) => [p.place.id, p]));
    return this.links().flatMap((link) => {
      const from = byId.get(link.from);
      const to = byId.get(link.to);
      if (!from || !to) return [];
      const ms = this.times()[link.id];
      return [
        {
          id: link.id,
          a: from.at,
          b: to.at,
          ms: ms ?? null,
          shown: shown(ms),
          label: `${from.place.name} and ${to.place.name}`,
        },
      ];
    });
  });
}
