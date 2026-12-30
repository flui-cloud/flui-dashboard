import { Component, effect, inject, untracked } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { spanFrom } from '../../model/log.models';
import { ApplicationService } from '../../service/application.service';
import { LogBook } from '../../service/log-book';
import { LogViewerComponent } from '../logs/log-viewer.component';

/** What one application wrote. */
@Component({
  selector: 'app-logs-tab',
  imports: [RouterLink, LogViewerComponent],
  providers: [LogBook],
  host: { class: 'fl-stack' },
  template: `
    <app-log-viewer named="part" [file]="apps.selectedApplication()?.slug ?? 'app'" />
    <a class="fl-link self-start" routerLink="/logs">See it together with everything else</a>
  `,
})
export class AppLogsTabComponent {
  protected readonly apps = inject(ApplicationService);

  constructor() {
    const book = inject(LogBook);
    const asked = inject(ActivatedRoute).snapshot.queryParamMap;
    let shown: string | undefined;
    effect(() => {
      const id = this.apps.selectedApplication()?.id;
      if (!id || id === shown) return;
      shown = id;
      untracked(() => book.open({ applications: [id] }, { span: spanFrom(asked) }));
    });
  }
}
