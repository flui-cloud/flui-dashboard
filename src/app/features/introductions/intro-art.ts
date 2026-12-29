import { Component, computed, input } from '@angular/core';
import { FlIcon } from '../../ui/primitives/icon';
import { INTRO_ICONS } from './intro-icons';
import { IntroPanelView } from './intro-panel';
import { INTRO_PANELS, INTRO_SCENES } from './intro-scenes';
import { Introduction } from './introduction.model';

/** The picture of one step. It repeats what the words say, so a screen reader skips it. */
@Component({
  selector: 'app-intro-art',
  imports: [FlIcon, IntroPanelView],
  providers: [INTRO_ICONS],
  host: { class: 'in-art', '[class.in-art--wide]': 'wide()', 'aria-hidden': 'true' },
  template: `
    <div class="in-floor"></div>
    <div class="in-art__box">
      <svg class="in-paths" [attr.width]="wide() ? 1056 : 393" [attr.height]="wide() ? 560 : 345">
        @for (shape of shapes(); track shape.id) {
          @if (shape.is === 'path') {
            <path [attr.d]="shape.d" />
          }
        }
      </svg>
      @for (shape of shapes(); track shape.id) {
        @switch (shape.is) {
          @case ('light') {
            <div
              class="in-light"
              [class]="shape.state ? 'is-' + shape.state : ''"
              [style.left.px]="shape.x"
              [style.top.px]="shape.y"
              [style.--tall.px]="shape.tall"
              [style.--round.px]="shape.wide"
            >
              <i class="in-ring in-ring--out"></i><i class="in-ring"></i><i class="in-ray"></i
              ><i class="in-tip"></i>
              @if (shape.name) {
                <span class="in-name"
                  >{{ shape.name }}<small>{{ shape.note }}</small></span
                >
              }
            </div>
          }
          @case ('block') {
            <div
              class="in-block"
              [class]="shape.state ? 'is-' + shape.state : ''"
              [style.left.px]="shape.x"
              [style.top.px]="shape.y"
              [style.--tall.px]="shape.tall"
              [style.--half.px]="shape.wide"
              [style.--round.px]="round(shape.wide)"
            >
              <i class="in-ring in-ring--out"></i><i class="in-ring"></i><i class="in-body"></i
              ><i class="in-lid"></i>
              <span class="in-name"
                >{{ shape.name }}<small>{{ shape.note }}</small></span
              >
            </div>
          }
          @case ('ground') {
            <div
              class="in-ground"
              [style.left.px]="shape.x - shape.wide"
              [style.top.px]="shape.y - shape.deep"
              [style.width.px]="2 * shape.wide"
              [style.height.px]="2 * shape.deep"
            ></div>
          }
          @case ('floors') {
            <div
              class="in-floors"
              [class.is-arriving]="shape.arriving"
              [style.left.px]="shape.x"
              [style.top.px]="shape.y"
              [style.--half.px]="shape.wide"
              [style.--each.px]="shape.each"
              [style.--round.px]="round(shape.wide)"
            >
              <i class="in-ring in-ring--out"></i><i class="in-ring"></i>
              <div [style.top.px]="shape.wide / 4">
                @for (n of five; track n) {
                  <i class="in-slab" [style.--n]="n" [style.animation-delay.s]="0.8 + 0.55 * n"></i>
                }
              </div>
              <span class="in-name"
                >{{ shape.name }}<small>{{ shape.note }}</small></span
              >
            </div>
          }
          @case ('agent') {
            <div class="in-agent" [style.left.px]="shape.x" [style.top.px]="shape.y">
              <span><fl-icon name="lucideBot" [size]="24" /></span>{{ shape.name }}
            </div>
          }
          @case ('spark') {
            <div
              class="in-spark"
              [style.left.px]="shape.x"
              [style.top.px]="shape.y"
              [style.--tall.px]="shape.tall"
              [style.animation-delay.s]="shape.delay"
            >
              <i class="in-ray"></i><i class="in-tip"></i>
            </div>
          }
          @case ('bead') {
            <i
              class="in-bead"
              [class.in-bead--asks]="shape.asks"
              [style.offset-path]="along(shape.d)"
              [style.animation-delay.s]="shape.delay ?? 0"
            ></i>
          }
        }
      }
      @for (shown of panel(); track shown.key) {
        <app-intro-panel
          [panel]="shown.panel"
          [wide]="wide()"
          [style.left.px]="place().left"
          [style.top.px]="place().top"
          [style.width.px]="place().width"
        />
      }
    </div>
  `,
})
export class IntroArt {
  readonly intro = input.required<Introduction>();
  readonly step = input.required<number>();
  readonly wide = input(false);

  protected readonly five = [0, 1, 2, 3, 4];
  protected readonly shapes = computed(() =>
    INTRO_SCENES[this.intro().section](this.step(), this.wide()),
  );
  /** Another step is another panel, so what happens in it plays from its beginning. */
  protected readonly panel = computed(() => [
    {
      key: `${this.intro().section} ${this.step()}`,
      panel: this.intro().panels[this.step()],
    },
  ]);
  protected readonly place = computed(
    () => INTRO_PANELS[this.intro().section][this.wide() ? 'wide' : 'narrow'][this.step()],
  );

  protected round(half: number): number {
    return Math.round(half * 1.7);
  }

  protected along(d: string): string {
    return `path('${d}')`;
  }
}
