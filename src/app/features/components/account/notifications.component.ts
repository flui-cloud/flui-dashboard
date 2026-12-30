import { Component, ElementRef, afterRenderEffect, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import {
  EmailHow,
  SOLVED_CHOICES,
  Solved,
  ToldAbout,
  askedIn,
  showRow,
} from '../../../core/services/told-about';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlPageHeader } from '../../../ui/patterns/page-header';
import { FlErrorState, FlLoadingState } from '../../../ui/patterns/states';
import { AlsoSentComponent } from './also-sent.component';
import { NotifyDevicesComponent } from './notify-devices.component';
import { NotifyDifferentComponent } from './notify-different.component';

/** What reaches the person besides the Inbox. The link at the end of every email opens it on that kind. */
@Component({
  selector: 'app-notifications',
  imports: [
    AlsoSentComponent,
    FlAlert,
    FlErrorState,
    FlLoadingState,
    FlPageHeader,
    NotifyDevicesComponent,
    NotifyDifferentComponent,
  ],
  providers: [ToldAbout],
  template: `
    <div class="fl-page">
      <fl-page-header
        title="Notifications"
        [breadcrumb]="[{ label: 'Account', link: '/account' }, { label: 'Notifications' }]"
      >
        <span headerMeta>Your Inbox keeps everything. Choose what also reaches you.</span>
      </fl-page-header>
      <div class="fl-stack">
        @if (told.problem(); as said) {
          <fl-alert tone="error" [title]="said" data-testid="problem" />
        }
        @if (told.notTheirs()) {
          <fl-alert tone="info" title="Only who runs the installation can stop that email" />
        }
        @if (!told.sends()) {
          <fl-alert tone="info" title="This installation does not send email yet" />
        }
        @switch (told.state()) {
          @case ('here') {
            <div class="fl-told">
              <div class="fl-stack">
                <section class="fl-panel" aria-label="What reaches you">
                  <div class="fl-told__row fl-told__row--head" aria-hidden="true">
                    <span>About</span><span>Devices</span><span>Email</span>
                  </div>
                  <ul class="fl-rows">
                    @for (topic of told.topics(); track topic.topic) {
                      <li
                        class="fl-told__row"
                        [attr.data-key]="topic.topic"
                        [attr.data-asked]="topic.topic === asked || null"
                        data-testid="topic"
                      >
                        <span class="fl-told__about">
                          {{ topic.label }}
                          <span class="fl-told__hint">{{ told.unheard(topic) ?? topic.hint }}</span>
                        </span>
                        <button
                          type="button"
                          role="switch"
                          class="fl-switch"
                          [attr.aria-label]="topic.label + ', on your devices'"
                          [attr.aria-checked]="topic.devices"
                          (click)="told.onDevices(topic, !topic.devices)"
                          data-testid="on-devices"
                        ></button>
                        @if (topic.byEmail; as how) {
                          <span class="fl-select-wrap">
                            <select
                              class="fl-select"
                              [attr.aria-label]="topic.label + ', by email'"
                              [value]="how"
                              (change)="told.byEmail(topic, picked($event))"
                              data-testid="by-email"
                            >
                              @for (one of told.emailsOf(topic); track one.value) {
                                <option [value]="one.value" [selected]="one.value === how">
                                  {{ one.label }}
                                </option>
                              }
                            </select>
                          </span>
                        } @else {
                          <span class="fl-told__none">Never</span>
                        }
                      </li>
                    }
                  </ul>
                </section>
                <section class="fl-panel" aria-label="When it is solved">
                  <div class="fl-told__row fl-told__row--two">
                    <span class="fl-told__about">
                      When it is solved
                      <span class="fl-told__hint">The second message, saying it is over</span>
                    </span>
                    <span class="fl-select-wrap">
                      <select
                        class="fl-select"
                        aria-label="When it is solved"
                        (change)="told.whenSolved(solved($event))"
                        data-testid="solved"
                      >
                        @for (one of solvedChoices; track one.value) {
                          <option [value]="one.value" [selected]="one.value === told.solved()">
                            {{ one.label }}
                          </option>
                        }
                      </select>
                    </span>
                  </div>
                </section>
              </div>
              <div class="fl-stack">
                <app-notify-devices />
                <app-notify-different />
                @if (told.runsIt()) {
                  <app-also-sent [asked]="asked" />
                }
              </div>
            </div>
          }
          @case ('failed') {
            <fl-error-state title="Flui did not answer" (retry)="told.load()" />
          }
          @default {
            <fl-loading-state [rows]="8" />
          }
        }
      </div>
    </div>
  `,
})
export class NotificationsComponent {
  protected readonly told = inject(ToldAbout);
  protected readonly asked = askedIn(inject(ActivatedRoute));
  protected readonly solvedChoices = SOLVED_CHOICES;

  constructor() {
    const page: HTMLElement = inject(ElementRef).nativeElement;
    let shown = false;
    afterRenderEffect(() => {
      if (shown || this.told.state() !== 'here') return;
      shown = true;
      showRow(page, this.asked);
    });
    void this.told.load();
  }

  protected picked(event: Event): EmailHow {
    return (event.target as HTMLSelectElement).value as EmailHow;
  }

  protected solved(event: Event): Solved {
    return (event.target as HTMLSelectElement).value as Solved;
  }
}
