import { Component, ElementRef, OnInit, afterRenderEffect, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { NotificationTopicDto } from '../../core/api/model/notificationTopicDto';
import { NotifyChoicesService } from '../../core/services/notify-choices.service';
import { PushService } from '../../core/services/push.service';
import { SOLVED_CHOICES, ToldAbout, askedIn, showRow } from '../../core/services/told-about';
import { NotifyDialogService } from '../../features/components/notify/notify-dialog.service';
import { FlIcon } from '../../ui/primitives/icon';
import { PhoneBar } from '../ui/bar';
import { PHONE_ICONS } from '../ui/icons';
import { PhoneNotifyTopic } from '../ui/notify-topic';
import { PhoneSheet } from '../ui/sheet';
import { PhoneWaiting } from '../ui/waiting';

/** What reaches the person besides the Inbox. The link at the end of every email opens it on that kind. */
@Component({
  selector: 'app-notifications-screen',
  imports: [FlIcon, PhoneBar, PhoneNotifyTopic, PhoneSheet, PhoneWaiting],
  providers: [PHONE_ICONS, ToldAbout],
  host: { class: 'fa-screen fa-screen--ground' },
  template: `
    <app-bar title="Notifications" back="/account" />
    <div class="fa-body fa-body--cards">
      <p class="fa-muted fa-told__intro">
        Your Inbox keeps everything. Choose what also reaches you.
      </p>
      @if (push.status() === 'on' || push.status() === 'off') {
        <div class="fa-card fa-card--rows">
          <ul class="fa-list">
            <li>
              <div class="fa-line">
                <span class="fa-line__text">On this phone</span>
                <button
                  type="button"
                  role="switch"
                  class="fa-switch"
                  aria-label="Notifications on this phone"
                  [attr.aria-checked]="push.status() === 'on'"
                  [disabled]="push.busy()"
                  (click)="turn()"
                  data-testid="push"
                ></button>
              </div>
            </li>
            @if (push.status() === 'on') {
              <li>
                <div class="fa-line">
                  <span class="fa-line__text"
                    >Say what it is about
                    <span class="fa-line__note">On the locked screen too</span></span
                  >
                  <button
                    type="button"
                    role="switch"
                    class="fa-switch"
                    aria-label="Say what it is about"
                    [attr.aria-checked]="push.names()"
                    [disabled]="push.busy()"
                    (click)="push.turnOn(!push.names())"
                    data-testid="push-names"
                  ></button>
                </div>
              </li>
              <li>
                <button
                  type="button"
                  class="fa-line"
                  [disabled]="push.busy()"
                  (click)="push.test()"
                  data-testid="push-test"
                >
                  <span class="fa-line__text">Send a test</span>
                  <fl-icon name="lucideBell" [size]="18" />
                </button>
              </li>
            }
          </ul>
        </div>
      } @else if (push.known()) {
        <p class="fa-muted fa-told__intro" data-testid="push-not">{{ whyNot() }}</p>
      }
      @if (push.problem() ?? (open() || solving() ? null : told.problem()); as said) {
        <p class="fa-note" role="alert">{{ said }}</p>
      }

      @switch (told.state()) {
        @case ('here') {
          @if (told.notTheirs()) {
            <p class="fa-muted fa-told__intro">
              Only who runs the installation can stop that email.
            </p>
          }
          @if (!told.sends()) {
            <p class="fa-muted fa-told__intro">This installation does not send email yet.</p>
          }
          <div class="fa-card fa-card--rows">
            <ul class="fa-list">
              @for (topic of told.topics(); track topic.topic) {
                <li [attr.data-key]="topic.topic" data-testid="topic">
                  <button type="button" class="fa-line" (click)="open.set(topic.topic)">
                    <span class="fa-line__text">{{ topic.label }}</span>
                    <span class="fa-told__where">
                      @if (topic.byEmail === 'now' && topic.topic !== 'weekly-report') {
                        <fl-icon name="lucideMail" [size]="18" />
                        <span class="sr-only">By email</span>
                      } @else if (topic.byEmail && topic.byEmail !== 'never') {
                        <fl-icon name="lucideCalendarDays" [size]="18" />
                        <span class="sr-only">In one email now and then</span>
                      }
                      @if (topic.devices) {
                        <fl-icon name="lucideSmartphone" [size]="18" />
                        <span class="sr-only">On your devices</span>
                      } @else if (!topic.byEmail || topic.byEmail === 'never') {
                        Inbox only
                      }
                    </span>
                    <fl-icon name="lucideChevronRight" [size]="18" />
                  </button>
                </li>
              }
            </ul>
          </div>

          <div class="fa-card fa-card--rows">
            <ul class="fa-list">
              <li>
                <button
                  type="button"
                  class="fa-line"
                  (click)="solving.set(true)"
                  data-testid="solved"
                >
                  <span class="fa-line__text"
                    >When it is solved
                    <span class="fa-line__note">{{ told.solvedLabel() }}</span></span
                  >
                  <fl-icon name="lucideChevronRight" [size]="18" />
                </button>
              </li>
            </ul>
          </div>

          @if (notify.chosen().length) {
            <h2 class="fa-heading">Different for</h2>
            <div class="fa-card fa-card--rows">
              <ul class="fa-list">
                @for (one of notify.chosen(); track one.id) {
                  <li>
                    <button
                      type="button"
                      class="fa-line"
                      (click)="dialog.open(one.about, one.id)"
                      data-testid="notify-choice"
                    >
                      <span class="fa-line__text">{{ one.name }}</span>
                      <span class="fa-line__value">{{ levels[one.level] }}</span>
                      <fl-icon name="lucideChevronRight" [size]="18" />
                    </button>
                  </li>
                }
              </ul>
            </div>
          }

          @if (told.runsIt()) {
            <h2 class="fa-heading">Also sent to</h2>
            @if (told.unlisted()) {
              <p class="fa-note" role="alert" data-testid="unlisted">
                The other addresses could not be read. Open the page again.
              </p>
            }
            <div class="fa-card fa-card--rows">
              <ul class="fa-list">
                @for (one of told.alsoSent(); track one.key) {
                  <li
                    [attr.data-key]="one.key"
                    [attr.data-asked]="one.key === asked || null"
                    data-testid="also"
                  >
                    <div class="fa-line">
                      <span class="fa-line__text"
                        >{{ one.label }}
                        <span class="fa-line__note">{{
                          one.kind === 'admins'
                            ? 'Warnings too, by email'
                            : one.warnings
                              ? 'Warnings too'
                              : 'Only critical'
                        }}</span></span
                      >
                      <button
                        type="button"
                        role="switch"
                        class="fa-switch"
                        [attr.aria-label]="one.label"
                        [attr.aria-checked]="one.kind === 'admins' ? one.warnings : one.on"
                        [disabled]="told.busy()"
                        (click)="
                          one.kind === 'admins'
                            ? told.warn(one, !one.warnings)
                            : told.turn(one, !one.on)
                        "
                      ></button>
                    </div>
                  </li>
                }
              </ul>
            </div>
          }
        }
        @case ('failed') {
          <div class="fa-empty">
            <span class="fa-disc fa-disc--large"
              ><fl-icon name="lucideCloudOff" [size]="32"
            /></span>
            <h2 class="fa-empty__title">Flui did not answer</h2>
            <button type="button" class="fa-btn" (click)="told.load()">Try again</button>
          </div>
        }
        @default {
          <app-waiting [rows]="8" />
        }
      }
    </div>
    @if (open(); as name) {
      <app-notify-topic [name]="name" (closed)="open.set(null)" />
    }
    @if (solving()) {
      <app-sheet title="When it is solved" (closed)="solving.set(false)">
        <p class="fa-muted fa-told__hint">The second message, saying it is over.</p>
        @if (told.problem(); as said) {
          <p class="fa-note" role="alert">{{ said }}</p>
        }
        <ul class="fa-list" role="radiogroup" aria-label="When it is solved">
          @for (one of solvedChoices; track one.value) {
            <li>
              <label class="fa-tick">
                <input
                  type="radio"
                  name="solved"
                  [checked]="told.solved() === one.value"
                  (change)="told.whenSolved(one.value)"
                  [attr.data-testid]="'solved-' + one.value"
                />
                <span class="fa-line__text">{{ one.label }}</span>
              </label>
            </li>
          }
        </ul>
        <button sheetFoot type="button" class="fa-btn" (click)="solving.set(false)">Done</button>
      </app-sheet>
    }
  `,
})
export class NotificationsScreen implements OnInit {
  protected readonly told = inject(ToldAbout);
  protected readonly push = inject(PushService);
  protected readonly notify = inject(NotifyChoicesService);
  protected readonly dialog = inject(NotifyDialogService);
  protected readonly asked = askedIn(inject(ActivatedRoute));
  protected readonly solvedChoices = SOLVED_CHOICES;
  protected readonly levels = { all: 'All', important: 'Important', nothing: 'Nothing' };

  protected readonly open = signal<NotificationTopicDto.TopicEnum | null>(null);
  protected readonly solving = signal(false);

  constructor() {
    const page: HTMLElement = inject(ElementRef).nativeElement;
    let shown = false;
    afterRenderEffect(() => {
      if (shown || this.told.state() !== 'here') return;
      shown = true;
      const topic = this.told.topics().find(({ topic }) => topic === this.asked);
      if (topic) this.open.set(topic.topic);
      else showRow(page, this.asked);
    });
    void this.told.load();
  }

  ngOnInit(): void {
    void this.push.look().catch(() => undefined);
    void this.notify.load().catch(() => undefined);
  }

  protected turn(): void {
    void (this.push.status() === 'on' ? this.push.turnOff() : this.push.turnOn());
  }

  protected whyNot(): string {
    if (this.push.status() === 'blocked') {
      return 'This phone blocks notifications. Allow them for Flui in its settings.';
    }
    return this.push.status() === 'install'
      ? 'To hear on this phone, add Flui to the home screen and open it from there.'
      : 'This browser cannot show notifications.';
  }
}
