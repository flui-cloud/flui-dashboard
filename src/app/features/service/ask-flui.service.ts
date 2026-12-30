import { Injectable, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { LayoutService } from '../../core/services/layout.service';
import { ChatStarter } from './chat-starter';

/** Asks the assistant from any page, and brings the assistant into view. */
@Injectable({ providedIn: 'root' })
export class AskFlui {
  private readonly starter = inject(ChatStarter);
  private readonly layout = inject(LayoutService);
  private readonly router = inject(Router);
  private readonly _asked = signal(0);

  readonly ready = this.starter.ready;
  /** Known only after asking: until then neither the questions nor the guide are shown. */
  readonly unable = this.starter.unable;
  readonly busy = this.starter.busy;
  /** Grows with every question, for the assistant beside the page to open. */
  readonly asked = this._asked.asReadonly();

  ask(question: string): void {
    if (!this.starter.start(question)) return;
    if (this.layout.phone()) void this.router.navigateByUrl('/assistant');
    else this._asked.update((n) => n + 1);
  }
}
