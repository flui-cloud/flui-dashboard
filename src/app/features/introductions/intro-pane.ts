import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Component, effect, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationStart, Router } from '@angular/router';
import { filter } from 'rxjs';
import { InstallPromptService } from '../../core/services/install-prompt.service';
import { AskFlui } from '../service/ask-flui.service';
import { IntroClock } from './intro-clock';
import { IntroPaneData } from './intro-open';
import { IntroStory } from './intro-story';
import { INTRODUCTIONS } from './introductions';

@Component({
  selector: 'app-intro-pane',
  imports: [IntroStory],
  providers: [IntroClock],
  host: {
    class: 'in-stage in-pane',
    '[class.in-pane--whole]': 'data.whole',
    '[class.in-pane--side]': '!data.whole',
    '[class.is-paused]': 'clock.paused()',
    '[class.is-turning]': 'clock.turning()',
    'data-testid': 'introduction',
  },
  template: `
    <span class="fl-sr" id="introduction-title">About {{ intro.title }}</span>
    <app-intro-story
      [intro]="intro"
      [closable]="true"
      [foot]="data.whole ? data.action : null"
      (closed)="dialog.close()"
    />
  `,
})
export class IntroPane {
  protected readonly clock = inject(IntroClock);
  protected readonly dialog = inject<DialogRef<void>>(DialogRef);
  protected readonly data = inject<IntroPaneData>(DIALOG_DATA);
  protected readonly intro = INTRODUCTIONS[this.data.section];

  constructor() {
    const { asked } = inject(AskFlui);
    const before = asked();
    // What it offers would open behind this pane.
    const install = inject(InstallPromptService);
    effect(() => {
      if (asked() !== before || install.dialogOpen()) this.dialog.close();
    });
    inject(Router)
      .events.pipe(
        filter((e) => e instanceof NavigationStart),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.dialog.close());
  }
}
