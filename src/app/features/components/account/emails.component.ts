import { NgTemplateOutlet } from '@angular/common';
import { Component, ElementRef, afterRenderEffect, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { EmailChoices, askedIn, showRow } from '../../../core/services/email-choices';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlPageHeader } from '../../../ui/patterns/page-header';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlErrorState, FlLoadingState } from '../../../ui/patterns/states';
import { FlButton } from '../../../ui/primitives/button';

/** What Flui emails you about. The link at the end of every email opens it on that kind. */
@Component({
  selector: 'app-emails',
  imports: [
    NgTemplateOutlet,
    FlAlert,
    FlButton,
    FlErrorState,
    FlLoadingState,
    FlPageHeader,
    FlPanel,
  ],
  providers: [EmailChoices],
  template: `
    <ng-template #rows let-list>
      <ul class="fl-rows">
        @for (row of list; track row.key) {
          <li
            class="fl-device"
            [attr.data-key]="row.key"
            [attr.data-asked]="row.key === asked || null"
            data-testid="email"
          >
            <span class="fl-device__text">
              {{ row.label }}
              <span class="fl-row-link__note block">{{ row.note }}</span>
            </span>
            <button
              flButton
              type="button"
              role="switch"
              [attr.aria-checked]="row.on"
              [attr.aria-label]="row.label"
              [disabled]="emails.busy()"
              (click)="row.change()"
            >
              {{ row.on ? 'Turn off' : 'Turn on' }}
            </button>
          </li>
        }
      </ul>
    </ng-template>

    <div class="fl-page">
      <fl-page-header
        title="Emails"
        [breadcrumb]="[{ label: 'Account', link: '/account' }, { label: 'Emails' }]"
      >
        <span headerMeta>What is off here still reaches your Inbox.</span>
      </fl-page-header>
      <div class="fl-stack">
        @if (emails.problem(); as said) {
          <fl-alert tone="error" [title]="said" data-testid="problem" />
        }
        @if (emails.notTheirs()) {
          <fl-alert tone="info" title="Only who runs the installation can stop that email" />
        }
        @if (!emails.sends()) {
          <fl-alert tone="info" title="This installation does not send email yet" />
        }
        @switch (emails.state()) {
          @case ('here') {
            <fl-panel title="Emails to you" [flush]="true">
              <ng-container
                [ngTemplateOutlet]="rows"
                [ngTemplateOutletContext]="{ $implicit: emails.mine() }"
              />
            </fl-panel>
            @if (emails.everyone().length) {
              <fl-panel title="Emails of the installation" [flush]="true" data-testid="everyone">
                <ng-container
                  [ngTemplateOutlet]="rows"
                  [ngTemplateOutletContext]="{ $implicit: emails.everyone() }"
                />
              </fl-panel>
            }
          }
          @case ('failed') {
            <fl-error-state title="Flui did not answer" (retry)="emails.load()" />
          }
          @default {
            <fl-loading-state [rows]="6" />
          }
        }
      </div>
    </div>
  `,
})
export class EmailsComponent {
  protected readonly emails = inject(EmailChoices);
  protected readonly asked = askedIn(inject(ActivatedRoute));

  constructor() {
    const page: HTMLElement = inject(ElementRef).nativeElement;
    let shown = false;
    afterRenderEffect(() => {
      if (shown || this.emails.state() !== 'here') return;
      shown = true;
      showRow(page, this.asked);
    });
    void this.emails.load();
  }
}
