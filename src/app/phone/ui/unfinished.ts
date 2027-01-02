import { Component } from '@angular/core';
import { UnfinishedInstall } from '../../features/components/catalog/unfinished-install';

/** An app whose setup stopped short, and the button that finishes it. */
@Component({
  selector: 'app-phone-unfinished',
  template: `
    @if (shown(); as install) {
      <div class="fa-state" data-testid="unfinished">
        <h2 class="fa-title fa-title--mid fa-warn">Setup not finished</h2>
        @if (failure() ?? why(); as text) {
          <p class="fa-note fa-note--quiet" role="status">{{ text }}</p>
        }
        @if (canFinish()) {
          <button
            type="button"
            class="fa-btn"
            [disabled]="finishing()"
            (click)="finish(install.id)"
            data-testid="finish"
          >
            {{ finishing() ? 'Finishing' : 'Try again' }}
          </button>
        }
      </div>
    } @else if (underWay()) {
      <div class="fa-state" data-testid="under-way">
        <h2 class="fa-title fa-title--mid">Setting up</h2>
      </div>
    }
  `,
})
export class PhoneUnfinished extends UnfinishedInstall {}
