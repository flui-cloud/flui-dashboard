import { Component, computed, input } from '@angular/core';

type Shape = 'lines' | 'reading' | 'cards' | 'card' | 'headline' | 'talk' | 'dial';

/** What is on its way, in the shape it will have, so nothing jumps when it comes. */
@Component({
  selector: 'app-waiting',
  host: { class: 'fa-waiting', role: 'status', 'aria-label': 'Loading' },
  template: `
    @switch (like()) {
      @case ('lines') {
        @for (width of widths(); track $index) {
          <span class="fa-waiting__line" [class.fa-waiting__line--tall]="tall()">
            @if (icon()) {
              <span class="fa-wait fa-wait--icon"></span>
            }
            <span class="fa-waiting__text">
              <span class="fa-wait" [style.width.%]="width"></span>
              @if (tall()) {
                <span class="fa-wait fa-wait--small" [style.width.%]="width * 0.6"></span>
              }
            </span>
            <span class="fa-wait fa-wait--end"></span>
          </span>
        }
      }
      @case ('reading') {
        <span class="fa-waiting__head">
          <span class="fa-wait fa-wait--figure"></span>
          <span class="fa-wait fa-wait--small" style="width: 130px"></span>
        </span>
        <span class="fa-wait fa-wait--chart"></span>
      }
      @case ('cards') {
        <span class="fa-card fa-card--bleed">
          <span class="fa-waiting__head fa-waiting__head--card">
            <span class="fa-wait" style="width: 45%"></span>
            <span class="fa-wait fa-wait--figure"></span>
          </span>
          <span class="fa-wait fa-wait--chart fa-wait--low"></span>
        </span>
        <span class="fa-card fa-card--rows">
          <span class="fa-waiting__line">
            <span class="fa-wait fa-wait--dot"></span>
            <span class="fa-waiting__text"><span class="fa-wait" style="width: 55%"></span></span>
          </span>
        </span>
        <span class="fa-card">
          <span class="fa-wait" style="width: 40%; margin-bottom: 18px"></span>
          <span class="fa-servers">
            @for (one of [1, 2, 3]; track one) {
              <span class="fa-wait fa-wait--well"></span>
            }
          </span>
        </span>
      }
      @case ('card') {
        <span class="fa-card">
          <span class="fa-wait fa-wait--icon"></span>
          <span class="fa-wait fa-wait--title" style="width: 75%; margin-top: 18px"></span>
          <span class="fa-wait" style="width: 50%; margin-top: 12px"></span>
          <span class="fa-waiting__acts">
            <span class="fa-wait fa-wait--button"></span>
            <span class="fa-wait fa-wait--button"></span>
          </span>
        </span>
      }
      @case ('headline') {
        <span class="fa-wait fa-wait--mark"></span>
        <span class="fa-waiting__title">
          <span class="fa-wait fa-wait--title" style="width: 88%"></span>
          <span class="fa-wait fa-wait--title" style="width: 62%"></span>
        </span>
        <span class="fa-wait fa-wait--button" style="width: 180px"></span>
      }
      @case ('talk') {
        <span class="fa-wait fa-wait--said" style="width: 62%"></span>
        <span class="fa-wait" style="width: 92%"></span>
        <span class="fa-wait" style="width: 84%"></span>
        <span class="fa-wait" style="width: 48%"></span>
      }
      @case ('dial') {
        <span class="fa-wait fa-wait--dial"></span>
      }
    }
  `,
})
export class PhoneWaiting {
  readonly like = input<Shape>('lines');
  readonly rows = input(4);
  readonly icon = input(false);
  /** Two lines of text each. */
  readonly tall = input(false);

  protected readonly widths = computed(() =>
    Array.from({ length: this.rows() }, (_, i) => [64, 46, 72, 54][i % 4]),
  );
}
