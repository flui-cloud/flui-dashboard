import { NgTemplateOutlet } from '@angular/common';
import { Component, TemplateRef, computed, inject, input, output } from '@angular/core';
import { FlIcon } from '../../ui/primitives/icon';
import { AskFlui } from '../service/ask-flui.service';
import { IntroArt } from './intro-art';
import { IntroClock } from './intro-clock';
import { INTRO_ICONS } from './intro-icons';
import { IntroAsk, IntroText } from './intro-pieces';
import { Introduction } from './introduction.model';

/** An introduction one step at a time, where there is no room for the three side by side. */
@Component({
  selector: 'app-intro-story',
  imports: [NgTemplateOutlet, FlIcon, IntroArt, IntroAsk, IntroText],
  providers: [INTRO_ICONS],
  host: { class: 'in-story' },
  template: `
    @let i = intro();
    @let at = clock.step();
    <div class="in-story__top">
      <div class="in-segments">
        @for (step of i.steps; track step.title) {
          <button
            type="button"
            [attr.aria-label]="'Step ' + ($index + 1) + ': ' + step.title"
            [attr.aria-current]="$index === at ? 'step' : null"
            (click)="clock.choose($index)"
            data-testid="intro-step"
          >
            <span>
              @if ($index <= at) {
                <i [class.is-now]="$index === at"></i>
              }
            </span>
          </button>
        }
      </div>
      <button
        type="button"
        class="in-quiet-button"
        [attr.aria-label]="clock.paused() ? 'Play' : 'Pause'"
        (click)="clock.toggle()"
        data-testid="intro-pause"
      >
        <fl-icon [name]="clock.paused() ? 'lucidePlay' : 'lucidePause'" [size]="16" />
      </button>
    </div>
    <div class="in-story__head">
      <h2 class="in-story__headline">{{ i.headline }}</h2>
      @if (closable()) {
        <button
          type="button"
          class="in-round"
          aria-label="Close"
          (click)="closed.emit()"
          data-testid="intro-close"
        >
          <fl-icon name="lucideX" [size]="20" />
        </button>
      }
    </div>
    <app-intro-art [intro]="i" [step]="at" />
    <div class="in-story__words">
      <h3>{{ i.steps[at].title }}</h3>
      <p>{{ i.steps[at].text }}</p>
    </div>
    <p class="in-more">
      @if (more(); as note) {
        @if (note.title) {
          <b>{{ note.title }}</b><br />
        }
        <app-intro-text [note]="note" />
      }
    </p>
    @if (!foot()) {
      <app-intro-ask [intro]="i" />
    } @else {
      <div class="in-story__foot">
        <div class="in-act"><ng-container [ngTemplateOutlet]="foot()!" /></div>
        @if (flui.ready()) {
          <button
            type="button"
            class="in-round"
            aria-label="Ask Flui"
            [disabled]="flui.busy()"
            (click)="flui.ask(i.question)"
            data-testid="intro-question"
          >
            <fl-icon name="lucideMessageCircle" [size]="24" />
          </button>
        } @else if (flui.unable()) {
          <a
            class="in-round"
            aria-label="Read the guide"
            [href]="i.guide"
            target="_blank"
            rel="noopener"
            data-testid="intro-guide"
          >
            <fl-icon name="lucideBookOpen" [size]="24" />
          </a>
        }
      </div>
    }
  `,
})
export class IntroStory {
  protected readonly clock = inject(IntroClock);
  protected readonly flui = inject(AskFlui);

  readonly intro = input.required<Introduction>();
  readonly closable = input(false);
  /** What to do next, kept in reach at the bottom of the screen. */
  readonly foot = input<TemplateRef<unknown> | null>(null);
  readonly closed = output<void>();

  protected readonly more = computed(() => {
    const { lead, similar, note, needs } = this.intro();
    return [{ title: '', text: [lead] }, similar ?? note, { title: 'Good to know', text: [needs] }][
      this.clock.step()
    ];
  });
}
