import { DialogRef } from '@angular/cdk/dialog';
import { Component, DestroyRef, Injector, TemplateRef, inject, input } from '@angular/core';
import { LayoutService } from '../../core/services/layout.service';
import { FlButton } from '../../ui/primitives/button';
import { FlIcon } from '../../ui/primitives/icon';
import { INTRO_ICONS } from './intro-icons';
import { loadIntroduction } from './intro-open';
import { IntroSection } from './introduction.model';

/** Tells again what a section is, once there is something in it. */
@Component({
  selector: 'app-intro-help',
  imports: [FlButton, FlIcon],
  providers: [INTRO_ICONS],
  host: { class: 'inline-flex' },
  template: `
    @if (layout.phone()) {
      <button
        type="button"
        class="fa-round"
        aria-label="What is this?"
        (click)="open()"
        data-testid="what-is-this"
      >
        <fl-icon name="lucideCircleHelp" [size]="20" />
      </button>
    } @else {
      <button flButton="ghost" size="sm" type="button" (click)="open()" data-testid="what-is-this">
        <fl-icon name="lucideCircleHelp" />What is this?
      </button>
    }
  `,
})
export class IntroHelp {
  protected readonly layout = inject(LayoutService);
  private readonly injector = inject(Injector);

  readonly section = input.required<IntroSection>();
  /** Offered at the foot of the introduction on a phone, which covers the page's own button. */
  readonly action = input<TemplateRef<unknown> | null>(null);

  private opening = false;
  private gone = false;
  private pane: DialogRef<void> | undefined;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.gone = true;
      // The page may turn out to be empty, and tell the same by itself.
      this.pane?.close();
    });
  }

  /** The pane is fetched the first time: a second press, or leaving meanwhile, must not open another. */
  protected async open(): Promise<void> {
    if (this.opening) return;
    this.opening = true;
    try {
      const open = await loadIntroduction();
      if (!this.gone) this.pane = open(this.injector, this.section(), this.action());
    } finally {
      this.opening = false;
    }
  }
}
