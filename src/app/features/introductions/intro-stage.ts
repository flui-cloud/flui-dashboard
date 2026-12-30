import { NgTemplateOutlet } from '@angular/common';
import {
  Component,
  DestroyRef,
  ElementRef,
  TemplateRef,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { FlIcon } from '../../ui/primitives/icon';
import { AskFlui } from '../service/ask-flui.service';
import { IntroArt } from './intro-art';
import { IntroClock } from './intro-clock';
import { INTRO_ICONS } from './intro-icons';
import { IntroAsk, IntroText } from './intro-pieces';
import { IntroStory } from './intro-story';
import { IntroSection } from './introduction.model';
import { INTRODUCTIONS } from './introductions';

/** The words, the picture and the four notes under them need this much. */
const WIDE = 1000;

/** The whole page of a section with nothing in it yet. */
@Component({
  selector: 'app-intro-stage',
  imports: [NgTemplateOutlet, FlIcon, IntroArt, IntroAsk, IntroText, IntroStory],
  providers: [INTRO_ICONS, IntroClock],
  host: {
    class: 'in-stage in-stage--page',
    '[class.is-paused]': 'clock.paused()',
    '[class.is-turning]': 'clock.turning()',
    'data-testid': 'introduction',
  },
  template: `
    @let i = intro();
    <ng-template #act>
      @if (blocked(); as why) {
        <p class="in-blocked" data-testid="unavailable">
          <fl-icon name="lucideLock" [size]="18" /><span>{{ why }}</span>
        </p>
      } @else if (action(); as next) {
        <ng-container [ngTemplateOutlet]="next" />
      }
    </ng-template>

    @if (wide()) {
      <div class="in-wide">
        <app-intro-art [intro]="i" [step]="clock.step()" [wide]="true" />
        <div class="in-words">
          <h1 class="in-words__title">{{ i.title }}</h1>
          <h2 class="in-words__headline">{{ i.headline }}</h2>
          <p class="in-words__lead">{{ i.lead }}</p>
          <ol class="in-steps">
            @for (step of i.steps; track step.title) {
              @let open = $index === clock.step();
              <li>
                <button
                  type="button"
                  class="in-step"
                  [class.is-open]="open"
                  [attr.aria-expanded]="open"
                  (click)="clock.choose($index)"
                  data-testid="intro-step"
                >
                  <span class="in-step__title">{{ step.title }}</span>
                  @if (open) {
                    <span class="in-step__bar"></span>
                    <span class="in-step__text">{{ step.text }}</span>
                  }
                </button>
              </li>
            }
          </ol>
        </div>
        <div class="in-tools">
          @if (tools(); as more) {
            <ng-container [ngTemplateOutlet]="more" />
          }
          <button type="button" class="in-ghost" (click)="clock.toggle()" data-testid="intro-pause">
            <fl-icon [name]="clock.paused() ? 'lucidePlay' : 'lucidePause'" [size]="14" />{{
              clock.paused() ? 'Play' : 'Pause'
            }}
          </button>
        </div>
      </div>
      <div class="in-foot" [class.in-foot--three]="!i.similar">
        <div>
          <div class="in-act"><ng-container [ngTemplateOutlet]="act" /></div>
          @if (!i.noteHasNeeds) {
            <p class="in-foot__needs">{{ i.needs }}</p>
          }
        </div>
        @if (i.similar; as similar) {
          <div>
            <b>{{ similar.title }}</b>
            <p><app-intro-text [note]="similar" /></p>
          </div>
        }
        <div>
          <b>{{ i.note.title }}</b>
          <p><app-intro-text [note]="i.note" /></p>
        </div>
        <div>
          <b>{{ flui.unable() ? 'Learn more' : 'Ask Flui' }}</b>
          <app-intro-ask [intro]="i" />
        </div>
      </div>
    } @else {
      @if (titled()) {
        <div class="in-top">
          <h1 class="in-words__title">{{ i.title }}</h1>
          @if (tools(); as more) {
            <ng-container [ngTemplateOutlet]="more" />
          }
        </div>
      }
      <app-intro-story [intro]="i" [foot]="act" />
    }
  `,
})
export class IntroStage {
  protected readonly clock = inject(IntroClock);
  protected readonly flui = inject(AskFlui);

  readonly section = input.required<IntroSection>();
  /** The button that makes the first one. */
  readonly action = input<TemplateRef<unknown> | null>(null);
  readonly tools = input<TemplateRef<unknown> | null>(null);
  /** Why nothing can be made here, said in place of the button. */
  readonly blocked = input<string | null>(null);

  /** False inside a screen that already says its name. */
  readonly titled = input(true);

  protected readonly intro = computed(() => INTRODUCTIONS[this.section()]);
  protected readonly wide = signal(false);

  constructor() {
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const watch = new ResizeObserver(([entry]) => this.wide.set(entry.contentRect.width >= WIDE));
    watch.observe(host);
    inject(DestroyRef).onDestroy(() => watch.disconnect());
  }
}
