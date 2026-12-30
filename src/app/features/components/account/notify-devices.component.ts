import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { provideIcons } from '@ng-icons/core';
import { lucideMonitor, lucidePlus, lucideSmartphone } from '@ng-icons/lucide';
import { firstValueFrom } from 'rxjs';
import { AccountService } from '../../../core/api/api/account.service';
import { WebSessionDto } from '../../../core/api/model/webSessionDto';
import { LayoutService } from '../../../core/services/layout.service';
import { PushService, PushStatus } from '../../../core/services/push.service';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlButton } from '../../../ui/primitives/button';
import { FlIcon } from '../../../ui/primitives/icon';
import { formatTimeSince } from '../../model/dns.models';
import { PhoneDialogService } from './phone-dialog.service';

const WHY_NOT: Partial<Record<PushStatus, string>> = {
  blocked: 'Blocked in the settings of the browser',
  install: 'Add Flui to the home screen first',
  none: 'This browser cannot show them',
};

/** The browsers that ring for this person, this one first. */
@Component({
  selector: 'app-notify-devices',
  imports: [FlAlert, FlButton, FlIcon, FlPanel],
  providers: [provideIcons({ lucideMonitor, lucidePlus, lucideSmartphone })],
  template: `
    <fl-panel title="Your devices" [flush]="true">
      @if (!layout.narrow()) {
        <button panelActions flButton="ghost" size="sm" type="button" (click)="phone.open()">
          <fl-icon name="lucidePlus" [size]="14" /> Add
        </button>
      }
      @if (push.problem() ?? problem(); as said) {
        <div class="p-4"><fl-alert tone="error" [title]="said" data-testid="push-problem" /></div>
      }
      <ul class="fl-rows">
        <li class="fl-told__line" data-testid="this-device">
          <fl-icon [name]="iconOf(here()?.device)" [size]="18" />
          <span class="fl-told__about">
            {{ here()?.device ?? 'This browser' }}
            <span class="fl-told__hint">{{ whyNot() ?? 'This device' }}</span>
          </span>
          @if (!whyNot()) {
            <button
              type="button"
              role="switch"
              class="fl-switch"
              aria-label="Notifications on this device"
              [attr.aria-checked]="push.status() === 'on'"
              [disabled]="push.busy()"
              (click)="turn()"
              data-testid="push"
            ></button>
          }
          @if (push.status() === 'on') {
            <span class="fl-told__more">
              <button
                flButton="ghost"
                size="sm"
                type="button"
                [disabled]="push.busy()"
                (click)="push.test()"
                data-testid="push-test"
              >
                Send a test
              </button>
              <button
                flButton="ghost"
                size="sm"
                type="button"
                [disabled]="push.busy()"
                title="On the locked screen too"
                (click)="push.turnOn(!push.names())"
                data-testid="push-names"
              >
                {{ push.names() ? 'Hide names' : 'Show names' }}
              </button>
            </span>
          }
        </li>
        @for (other of others(); track other.id) {
          <li class="fl-told__line" data-testid="other-device">
            <fl-icon [name]="iconOf(other.device)" [size]="18" />
            <span class="fl-told__about">
              {{ other.device }}
              <span class="fl-told__hint">Used {{ since(other.lastSeenAt) }}</span>
            </span>
            <button
              type="button"
              role="switch"
              class="fl-switch"
              aria-checked="true"
              [attr.aria-label]="'Notifications on ' + other.device"
              [disabled]="busy()"
              (click)="mute(other)"
              data-testid="mute"
            ></button>
          </li>
        }
      </ul>
    </fl-panel>
  `,
})
export class NotifyDevicesComponent implements OnInit {
  private readonly api = inject(AccountService);
  protected readonly push = inject(PushService);
  protected readonly layout = inject(LayoutService);
  protected readonly phone = inject(PhoneDialogService);

  private readonly sessions = signal<readonly WebSessionDto[]>([]);
  protected readonly busy = signal(false);
  protected readonly problem = signal<string | null>(null);
  protected readonly here = computed(() => this.sessions().find((s) => s.current));
  protected readonly others = computed(() =>
    this.sessions().filter((s) => !s.current && s.notifications),
  );
  protected readonly whyNot = computed(() => WHY_NOT[this.push.status()] ?? null);

  ngOnInit(): void {
    void this.push.look().catch(() => undefined);
    void this.load();
  }

  protected turn(): void {
    void (this.push.status() === 'on' ? this.push.turnOff() : this.push.turnOn());
  }

  protected iconOf(device = ''): string {
    return /iphone|ipad|android/i.test(device) ? 'lucideSmartphone' : 'lucideMonitor';
  }

  protected since(at: string): string {
    return formatTimeSince(at).toLowerCase();
  }

  /** It is turned on again from that browser: only there can it be asked. */
  protected async mute({ id }: WebSessionDto): Promise<void> {
    this.busy.set(true);
    this.problem.set(null);
    try {
      await firstValueFrom(this.api.pushControllerTurnOffOther(id));
    } catch (error) {
      if ((error as { status?: number }).status !== 404) {
        this.problem.set('Notifications are still on there. Try again.');
      }
    }
    await this.load();
    this.busy.set(false);
  }

  private async load(): Promise<void> {
    try {
      this.sessions.set(await firstValueFrom(this.api.accountSessionsControllerList()));
    } catch {
      // Only this browser is shown, and it is known without the list.
    }
  }
}
