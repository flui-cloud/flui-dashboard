import { Component, computed, inject, input } from '@angular/core';
import { AskFlui } from '../service/ask-flui.service';
import { IntroNote, Introduction } from './introduction.model';

@Component({
  selector: 'app-intro-text',
  template: `@for (piece of pieces(); track $index) {
    @if (piece.strong) {
      <b>{{ piece.text }}</b>
    } @else {
      <ng-container>{{ piece.text }}</ng-container>
    }
  }`,
})
export class IntroText {
  readonly note = input.required<IntroNote>();
  protected readonly pieces = computed(() =>
    this.note().text.map((piece) =>
      typeof piece === 'string'
        ? { text: piece, strong: false }
        : { text: piece.strong, strong: true },
    ),
  );
}

/** Questions for the assistant, or the guide where no model is connected. */
@Component({
  selector: 'app-intro-ask',
  host: { class: 'in-ask' },
  template: `
    @if (flui.ready()) {
      @for (question of intro().questions; track question) {
        <button
          type="button"
          [disabled]="flui.busy()"
          (click)="flui.ask(question)"
          data-testid="intro-question"
        >
          {{ question }}
        </button>
      }
    } @else if (flui.unable()) {
      <a [href]="intro().guide" target="_blank" rel="noopener" data-testid="intro-guide">
        Read the guide
      </a>
    }
  `,
})
export class IntroAsk {
  protected readonly flui = inject(AskFlui);
  readonly intro = input.required<Introduction>();
}
