import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { OperatorsService } from '../../core/api/api/operators.service';
import { OperatorDto } from '../../core/api/model/operatorDto';
import { AuthService } from '../../core/services/auth.service';
import { LayoutService } from '../../core/services/layout.service';
import { MaskModeService } from '../../core/services/mask-mode.service';
import { PushService } from '../../core/services/push.service';
import { SandboxService } from '../../core/services/sandbox.service';
import { CostsService } from '../../features/service/costs.service';
import { FleetService } from '../../features/service/fleet.service';
import { PlatformUpdateService } from '../../features/service/platform-update.service';
import { userBadge } from '../../layout/console/user-badge';
import { ToastService } from '../../shared/services/toast.service';
import { FlIcon } from '../../ui/primitives/icon';
import { ChatStarter } from '../../features/service/chat-starter';
import { PhoneBar } from '../ui/bar';
import { PHONE_ICONS } from '../ui/icons';

interface Line {
  readonly label: string;
  readonly link: string;
  readonly fragment?: string;
  readonly value?: string;
  readonly warn?: boolean;
}

@Component({
  selector: 'app-account-screen',
  imports: [RouterLink, FlIcon, PhoneBar],
  providers: [PHONE_ICONS],
  host: { class: 'fa-screen fa-screen--ground' },
  template: `
    <app-bar back="/assistant" />
    <div class="fa-body fa-body--cards">
      <div class="fa-person">
        <span class="fa-avatar fa-avatar--big">{{ badge().initials }}</span>
        <span class="fa-line__text">
          <h1 class="fa-person__name">{{ badge().name }}</h1>
          <span class="fa-line__note">{{ role() }}</span>
        </span>
      </div>

      @if (!sandbox.visitor()) {
        <div class="fa-card fa-card--rows">
          <ul class="fa-list">
            @if (operators(); as list) {
              <li>
                @if (list.length) {
                  <div class="fa-line">
                    <span class="fa-line__text" id="fa-watch">Flui keeps watch</span>
                    <button
                      type="button"
                      role="switch"
                      class="fa-switch"
                      aria-labelledby="fa-watch"
                      [attr.aria-checked]="watching()"
                      [disabled]="busy()"
                      (click)="watch()"
                      data-testid="watch"
                    ></button>
                  </div>
                } @else {
                  <a class="fa-line" routerLink="/operators/new" data-testid="watch-new">
                    <span class="fa-line__text">Flui keeps watch</span>
                    <span class="fa-line__value">Set up</span>
                    <fl-icon name="lucideChevronRight" [size]="18" />
                  </a>
                }
              </li>
            }
            @if (canPush()) {
              <li>
                <div class="fa-line">
                  <span class="fa-line__text" id="fa-push">Notifications</span>
                  <button
                    type="button"
                    role="switch"
                    class="fa-switch"
                    aria-labelledby="fa-push"
                    [attr.aria-checked]="push.status() === 'on'"
                    [disabled]="push.busy()"
                    (click)="push.status() === 'on' ? push.turnOff() : push.turnOn()"
                    data-testid="push"
                  ></button>
                </div>
              </li>
            }
            @for (line of own(); track line.label) {
              <li>
                <a class="fa-line" [routerLink]="line.link" [fragment]="line.fragment">
                  <span class="fa-line__text">{{ line.label }}</span>
                  <span class="fa-line__value" [class.fa-warn]="line.warn">{{ line.value }}</span>
                  <fl-icon name="lucideChevronRight" [size]="18" />
                </a>
              </li>
            }
          </ul>
        </div>
        @if (push.problem(); as said) {
          <p class="fa-note" role="alert">{{ said }}</p>
        }
      }

      @if (installation().length) {
        <div class="fa-card fa-card--rows">
          <ul class="fa-list">
            @for (line of installation(); track line.label) {
              <li>
                <a class="fa-line" [routerLink]="line.link" [attr.data-testid]="'to-' + line.label">
                  <span class="fa-line__text">{{ line.label }}</span>
                  <span class="fa-line__value" [class.fa-warn]="line.warn">{{ line.value }}</span>
                  <fl-icon name="lucideChevronRight" [size]="18" />
                </a>
              </li>
            }
          </ul>
        </div>
      }

      <div class="fa-card fa-card--rows">
        <ul class="fa-list">
          <li>
            <button type="button" class="fa-line" (click)="layout.toggle()" data-testid="layout">
              <span class="fa-line__text">Open the full dashboard</span>
              <fl-icon name="lucideChevronRight" [size]="18" />
            </button>
          </li>
        </ul>
      </div>
      <button
        type="button"
        class="fa-btn fa-btn--plain"
        style="margin-top: auto"
        (click)="leave()"
        data-testid="sign-out"
      >
        Sign out
      </button>
    </div>
  `,
})
export class AccountScreen implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly mask = inject(MaskModeService);
  private readonly models = inject(ChatStarter);
  private readonly fleet = inject(FleetService);
  private readonly costs = inject(CostsService);
  private readonly updates = inject(PlatformUpdateService);
  private readonly watchers = inject(OperatorsService);
  private readonly toast = inject(ToastService);
  protected readonly push = inject(PushService);
  protected readonly layout = inject(LayoutService);
  protected readonly sandbox = inject(SandboxService);

  protected readonly operators = signal<OperatorDto[] | null>(null);
  protected readonly busy = signal(false);

  protected readonly badge = computed(() =>
    userBadge(this.auth.currentUser(), {
      masked: this.mask.enabled(),
      visitor: this.sandbox.visitor(),
    }),
  );
  protected readonly role = computed(() => {
    if (this.sandbox.visitor()) return 'Looking around';
    return this.auth.currentUser()?.isAdmin ? 'Administrator' : this.badge().email;
  });
  protected readonly watching = computed(
    () => this.operators()?.some((o) => !o.suspendedAt && o.watches.length > 0) ?? false,
  );
  protected readonly canPush = computed(() => ['on', 'off'].includes(this.push.status()));

  protected readonly own = computed<Line[]>(() => [
    {
      label: 'Model',
      link: '/settings',
      fragment: 'inference-connections',
      value: this.models.known() ? (this.models.ready() ? 'Connected' : 'Connect') : '',
    },
    ...(this.push.status() === 'on'
      ? [
          {
            label: 'What to be told',
            link: '/account/details',
            value: this.push.everything() ? 'All' : 'Important',
          },
        ]
      : []),
    { label: 'Emails', link: '/account/emails' },
    { label: 'Sign-in and devices', link: '/account/details' },
  ]);

  protected readonly installation = computed<Line[]>(() => {
    if (this.sandbox.inSandbox()) return [];
    const lines: Line[] = [];
    const covered = this.fleet.coverage()?.summary;
    if (this.fleet.coverageState() !== 'forbidden') {
      const alarms = covered?.alarms ?? 0;
      const value = !covered ? '' : alarms ? `${alarms} to look at` : 'All good';
      lines.push({ label: 'Backups', link: '/management/backup', value, warn: alarms > 0 });
    }
    const costs = this.costs.costs();
    if (costs) {
      const month = costs.totals.find((m) => m.current);
      const total = month && (month.forecastGross ?? month.forecastNet ?? month.spentNet);
      lines.push({
        label: 'Costs',
        link: '/infrastructure/costs',
        value: typeof total === 'number' ? `${money(total, costs.currency)} this month` : '',
      });
    }
    if (this.updates.status()) {
      lines.push({
        label: 'Updates',
        link: '/management/updates',
        value: this.updates.updateAvailable() ? '1 available' : 'Up to date',
      });
    }
    return lines;
  });

  ngOnInit(): void {
    void this.push.look().catch(() => undefined);
    if (!this.sandbox.inSandbox()) {
      void this.fleet.loadCoverage();
      void this.costs.load(1);
      void this.updates.ensureLoaded();
    }
    if (this.sandbox.allows('GET', '/operators')) void this.loadOperators();
  }

  /** Stops all of them, or sets back to work the ones this same person paused. */
  protected async watch(): Promise<void> {
    const on = this.watching();
    this.busy.set(true);
    try {
      const some = (this.operators() ?? []).filter((o) =>
        on ? !o.suspendedAt : o.suspendedReason === 'person',
      );
      for (const { id } of some) {
        await firstValueFrom(
          on
            ? this.watchers.operatorsControllerSuspend(id)
            : this.watchers.operatorsControllerResume(id),
        );
      }
    } catch {
      this.toast.showError('That did not work. Try again.');
    }
    await this.loadOperators();
    this.busy.set(false);
  }

  protected leave(): void {
    this.auth.logout().subscribe({
      error: () => this.toast.showError('You are still signed in. Check your connection.'),
    });
  }

  private async loadOperators(): Promise<void> {
    try {
      this.operators.set(await firstValueFrom(this.watchers.operatorsControllerList()));
    } catch {
      this.operators.set(null);
    }
  }
}

function money(amount: number, currency: string): string {
  return new Intl.NumberFormat('en', {
    style: 'currency',
    currency,
    maximumFractionDigits: amount < 10 ? 2 : 0,
  }).format(amount);
}
