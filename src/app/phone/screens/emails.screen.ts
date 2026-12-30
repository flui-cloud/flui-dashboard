import { NgTemplateOutlet } from '@angular/common';
import { Component, ElementRef, afterRenderEffect, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { EmailChoices, askedIn, showRow } from '../../core/services/email-choices';
import { FlIcon } from '../../ui/primitives/icon';
import { PhoneBar } from '../ui/bar';
import { PHONE_ICONS } from '../ui/icons';
import { PhoneWaiting } from '../ui/waiting';

/** What Flui emails you about, one switch each. The link at the end of every email opens it. */
@Component({
  selector: 'app-emails-screen',
  imports: [NgTemplateOutlet, FlIcon, PhoneBar, PhoneWaiting],
  providers: [PHONE_ICONS, EmailChoices],
  host: { class: 'fa-screen fa-screen--ground' },
  template: `
    <ng-template #rows let-list>
      <div class="fa-card fa-card--rows">
        <ul class="fa-list">
          @for (row of list; track row.key) {
            <li
              [attr.data-key]="row.key"
              [attr.data-asked]="row.key === asked || null"
              data-testid="email"
            >
              <div class="fa-line">
                <span class="fa-line__text"
                  >{{ row.label }}
                  @if (row.note !== 'On' && row.note !== 'Off') {
                    <span class="fa-line__note">{{ row.note }}</span>
                  }
                </span>
                <button
                  type="button"
                  role="switch"
                  class="fa-switch"
                  [attr.aria-label]="row.label"
                  [attr.aria-checked]="row.on"
                  [disabled]="emails.busy()"
                  (click)="row.change()"
                ></button>
              </div>
            </li>
          }
        </ul>
      </div>
    </ng-template>

    <app-bar title="Emails" back="/account" />
    <div class="fa-body fa-body--cards">
      @switch (emails.state()) {
        @case ('here') {
          @if (emails.problem(); as said) {
            <p class="fa-note" role="alert">{{ said }}</p>
          }
          @if (emails.notTheirs()) {
            <p class="fa-muted" style="margin: 0 8px">
              Only who runs the installation can stop that email.
            </p>
          }
          @if (!emails.sends()) {
            <p class="fa-muted" style="margin: 0 8px">This installation does not send email yet.</p>
          }
          <ng-container
            [ngTemplateOutlet]="rows"
            [ngTemplateOutletContext]="{ $implicit: emails.mine() }"
          />
          @if (emails.everyone().length) {
            <h2 class="fa-heading">For the installation</h2>
            <ng-container
              [ngTemplateOutlet]="rows"
              [ngTemplateOutletContext]="{ $implicit: emails.everyone() }"
            />
          }
          <p class="fa-muted" style="margin: 0 8px">What is off here still reaches your Inbox.</p>
        }
        @case ('failed') {
          <div class="fa-empty">
            <span class="fa-disc fa-disc--large"
              ><fl-icon name="lucideCloudOff" [size]="32"
            /></span>
            <h2 class="fa-empty__title">Flui did not answer</h2>
            <button type="button" class="fa-btn" (click)="emails.load()">Try again</button>
          </div>
        }
        @default {
          <app-waiting [rows]="8" />
        }
      }
    </div>
  `,
})
export class EmailsScreen {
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
