import { Component, computed, input, model } from '@angular/core';
import { Point, Usual } from '../model/usual';

const WIDTH = 390;
const EDGE = 4;
/** Where the newest point is, so that the ring around it stays whole. */
const EDGE_READ = 16;
const ROOM = 12;

let next = 0;

/** One line, where it usually is, and a finger to read it with. */
@Component({
  selector: 'app-phone-chart',
  host: { class: 'fa-chart', '[style.height.px]': 'height()' },
  template: `
    <svg
      [attr.viewBox]="'0 0 ' + width + ' ' + height()"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      @if (band(); as b) {
        <defs>
          <clipPath [id]="id + 'h'">
            <rect x="0" y="0" [attr.width]="width" [attr.height]="b.top" />
          </clipPath>
          <clipPath [id]="id + 'l'">
            <rect x="0" [attr.y]="b.top" [attr.width]="width" [attr.height]="height()" />
          </clipPath>
        </defs>
        <rect
          class="fa-chart__band"
          x="0"
          [attr.y]="b.top"
          [attr.width]="width"
          [attr.height]="b.height"
        />
      }
      <path
        class="fa-chart__line"
        vector-effect="non-scaling-stroke"
        [attr.d]="path()"
        [attr.clip-path]="band() ? 'url(#' + id + 'l)' : null"
      />
      @if (band()) {
        <path
          class="fa-chart__line fa-chart__line--high"
          vector-effect="non-scaling-stroke"
          [attr.d]="path()"
          [attr.clip-path]="'url(#' + id + 'h)'"
        />
      }
    </svg>
    @if (readable()) {
      @if (band(); as b) {
        <span class="fa-chart__usual" [style.top.px]="b.top">Usual</span>
      }
      @if (cursor(); as c) {
        <span class="fa-chart__cursor" [style.left.%]="c.left" [style.--at]="c.top + 'px'"></span>
      }
      <input
        type="range"
        min="0"
        [max]="points().length - 1"
        [value]="at()"
        [attr.aria-label]="label()"
        [attr.aria-valuetext]="saying()"
        (input)="picked.set(+$any($event.target).value)"
        data-testid="scrub"
      />
    }
  `,
})
export class PhoneChart {
  readonly points = input.required<readonly Point[]>();
  readonly usual = input<Usual | null>(null);
  readonly height = input(250);
  /** The top of the scale; without it, what the line needs. */
  readonly top = input<number | null>(null);
  readonly readable = input(false);
  readonly label = input('');
  readonly saying = input('');
  /** The point under the finger; null follows the newest one. */
  readonly picked = model<number | null>(null);

  protected readonly width = WIDTH;
  protected readonly id = `fa-chart-${next++}`;

  protected readonly at = computed(() =>
    Math.min(this.picked() ?? Infinity, this.points().length - 1),
  );

  private readonly end = computed(() => (this.readable() ? EDGE_READ : EDGE));
  private readonly max = computed(
    () =>
      this.top() ??
      (Math.max(...this.points().map((p) => p.value ?? 0), this.usual()?.high ?? 0) || 1),
  );
  private readonly y = (value: number): number => {
    const room = this.height() - ROOM * 2;
    return this.height() - ROOM - (Math.min(value, this.max()) / this.max()) * room;
  };
  private readonly x = (i: number): number =>
    EDGE + (i * (WIDTH - EDGE - this.end())) / Math.max(1, this.points().length - 1);

  protected readonly band = computed(() => {
    const usual = this.usual();
    if (!usual) return null;
    const middle = this.y((usual.low + usual.high) / 2);
    const top = Math.min(this.y(usual.high) - 6, middle - 10);
    return { top, height: Math.max(this.y(usual.low) + 6, middle + 10) - top };
  });

  protected readonly path = computed(() => {
    let pen = 'M';
    let path = '';
    this.points().forEach((p, i) => {
      if (p.value === null) {
        pen = 'M';
        return;
      }
      path += `${pen}${this.x(i).toFixed(1)} ${this.y(p.value).toFixed(1)}`;
      pen = 'L';
    });
    return path;
  });

  protected readonly cursor = computed(() => {
    const value = this.points()[this.at()]?.value;
    if (value === null || value === undefined) return null;
    return { left: (this.x(this.at()) / WIDTH) * 100, top: this.y(value) };
  });
}
