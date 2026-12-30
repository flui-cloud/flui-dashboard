import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { provideIcons } from '@ng-icons/core';
import {
  lucideBell,
  lucideBellOff,
  lucideBellRing,
  lucideMail,
  lucideShare,
  lucideSmartphone,
  lucideSquarePlus,
} from '@ng-icons/lucide';
import { AppInstallService } from '../../../core/services/app-install.service';
import { LayoutService } from '../../../core/services/layout.service';
import { PushService, PushStatus } from '../../../core/services/push.service';
import { NotifyChoicesService } from '../../../core/services/notify-choices.service';
import { FlSegmented } from '../../../ui/patterns/filter-bar';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlButton } from '../../../ui/primitives/button';
import { FlIcon } from '../../../ui/primitives/icon';
import { NotifyDialogService } from '../notify/notify-dialog.service';
import { PhoneDialogService } from './phone-dialog.service';

const LOOK: Record<PushStatus, { icon: string; note: string; tone: string }> = {
  on: { icon: 'lucideBellRing', note: 'On', tone: 'on' },
  off: { icon: 'lucideBell', note: 'Off', tone: 'off' },
  blocked: { icon: 'lucideBellOff', note: 'Blocked', tone: 'blocked' },
  install: { icon: 'lucideBell', note: 'Needs the app', tone: 'off' },
  none: { icon: 'lucideBellOff', note: 'Not on this browser', tone: 'off' },
};

/** The app on the home screen, and being told when something needs the person. */
@Component({
  selector: 'app-this-device',
  imports: [RouterLink, FlAlert, FlPanel, FlButton, FlIcon, FlSegmented],
  providers: [
    provideIcons({
      lucideBell,
      lucideBellOff,
      lucideBellRing,
      lucideMail,
      lucideShare,
      lucideSmartphone,
      lucideSquarePlus,
    }),
  ],
  host: { class: 'fl-stack' },
  template: `
    <fl-panel title="This device" [flush]="true">
      @if (push.problem(); as problem) {
        <div class="p-4">
          <fl-alert tone="error" title="That did not work" data-testid="push-problem">{{
            problem
          }}</fl-alert>
        </div>
      }
      <ul class="fl-rows">
        <li class="fl-device" data-testid="notifications">
          <span class="fl-device__icon" [attr.data-tone]="look().tone">
            <fl-icon [name]="look().icon" [size]="20" />
          </span>
          <span class="fl-device__text">
            Notifications
            <span class="fl-row-link__note block" data-testid="push-status">{{ look().note }}</span>
          </span>
          @switch (push.status()) {
            @case ('on') {
              <button
                flButton
                type="button"
                [disabled]="push.busy()"
                (click)="push.turnOff()"
                data-testid="push-off"
              >
                Turn off
              </button>
            }
            @case ('off') {
              <button
                flButton="primary"
                type="button"
                [disabled]="push.busy()"
                (click)="push.turnOn()"
                data-testid="push-on"
              >
                Turn on
              </button>
            }
            @case ('blocked') {
              <button
                flButton="ghost"
                type="button"
                [attr.aria-expanded]="help()"
                (click)="help.set(!help())"
              >
                Fix it
              </button>
            }
          }
          @if (push.status() === 'blocked' && help()) {
            <p class="fl-device__more">Allow notifications for Flui in the browser's settings.</p>
          }
          @if (push.status() === 'on') {
            <div class="fl-device__more fl-row">
              <fl-segmented
                label="What to be told"
                [options]="choices"
                [value]="push.everything() ? 'all' : 'important'"
                (valueChange)="push.turnOn($event === 'all')"
              />
              <button
                flButton="ghost"
                type="button"
                [disabled]="push.busy()"
                (click)="push.test()"
                data-testid="push-test"
              >
                Test
              </button>
              <button
                flButton="ghost"
                type="button"
                [disabled]="push.busy()"
                [attr.aria-pressed]="push.names()"
                title="On the locked screen too"
                (click)="push.turnOn(push.everything(), !push.names())"
                data-testid="push-names"
              >
                {{ push.names() ? 'Hide names' : 'Show names' }}
              </button>
            </div>
          }
        </li>
        @if (!layout.narrow()) {
          <li class="fl-device" data-testid="on-your-phone">
            <span class="fl-device__icon"><fl-icon name="lucideSmartphone" [size]="20" /></span>
            <span class="fl-device__text">
              Flui on your phone
              <span class="fl-row-link__note block">Scan a code to add it</span>
            </span>
            <button flButton type="button" (click)="onPhone.open()">Show code</button>
          </li>
        }
        @if (install.installed() || install.canAsk() || install.byHand()) {
          <li class="fl-device" data-testid="install">
            <span class="fl-device__icon" [attr.data-tone]="install.installed() ? 'on' : 'off'">
              <fl-icon name="lucideSmartphone" [size]="20" />
            </span>
            <span class="fl-device__text">
              Flui app
              <span class="fl-row-link__note block">{{
                install.installed() ? 'Installed' : 'Not installed'
              }}</span>
            </span>
            @if (install.canAsk()) {
              <button flButton type="button" (click)="install.ask()">Install</button>
            } @else if (install.byHand()) {
              <button
                flButton
                type="button"
                [attr.aria-expanded]="steps()"
                (click)="steps.set(!steps())"
              >
                Install
              </button>
              @if (steps()) {
                <ol class="fl-device__more fl-device__steps">
                  <li><fl-icon name="lucideShare" [size]="20" /> Share</li>
                  <li><fl-icon name="lucideSquarePlus" [size]="20" /> Add to Home Screen</li>
                </ol>
              }
            }
          </li>
        }
      </ul>
    </fl-panel>
    <fl-panel title="Emails" [flush]="true">
      <div class="fl-device" data-testid="emails">
        <span class="fl-device__icon"><fl-icon name="lucideMail" [size]="20" /></span>
        <span class="fl-device__text">What Flui emails you about</span>
        <a flButton routerLink="/account/emails">Choose</a>
      </div>
    </fl-panel>
    @if (chosen.chosen().length) {
      <fl-panel title="Notifications by app and project" [flush]="true">
        <ul class="fl-rows">
          @for (one of chosen.chosen(); track one.id) {
            <li class="fl-device" data-testid="notify-choice">
              <span class="fl-device__text">
                {{ one.name }}
                <span class="fl-row-link__note block">{{
                  one.about === 'project' ? 'Project' : 'App'
                }}</span>
              </span>
              <button flButton type="button" (click)="notify.open(one.about, one.id)">
                {{ levels[one.level] }}
              </button>
            </li>
          }
        </ul>
      </fl-panel>
    }
  `,
})
export class ThisDeviceComponent implements OnInit {
  protected readonly push = inject(PushService);
  protected readonly install = inject(AppInstallService);
  protected readonly layout = inject(LayoutService);
  protected readonly onPhone = inject(PhoneDialogService);
  protected readonly help = signal(false);
  protected readonly steps = signal(false);
  protected readonly look = computed(() => LOOK[this.push.status()]);
  protected readonly chosen = inject(NotifyChoicesService);
  protected readonly notify = inject(NotifyDialogService);
  protected readonly levels = { all: 'All', important: 'Important', nothing: 'Nothing' };
  protected readonly choices = [
    { value: 'important', label: 'Important' },
    { value: 'all', label: 'All' },
  ];

  ngOnInit(): void {
    void this.push.look().catch(() => undefined);
    void this.chosen.load().catch(() => undefined);
  }
}
