import { Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { FlPageHeader } from '../../../ui/patterns/page-header';
import { askedIn } from '../../model/log.models';
import { LogBook } from '../../service/log-book';
import { LogViewerComponent } from './log-viewer.component';

/** What was written by everything this person may read, in one list. */
@Component({
  selector: 'app-logs-page',
  imports: [FlPageHeader, LogViewerComponent],
  providers: [LogBook],
  host: { class: 'fl-page' },
  template: `
    <fl-page-header title="Logs" />
    <app-log-viewer [picks]="true" />
  `,
})
export class LogsPageComponent {
  constructor() {
    inject(LogBook).open({}, askedIn(inject(ActivatedRoute).snapshot.queryParamMap));
  }
}
