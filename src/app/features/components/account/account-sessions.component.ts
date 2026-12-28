import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { provideIcons } from '@ng-icons/core';
import { lucideBellRing } from '@ng-icons/lucide';
import { Observable } from 'rxjs';
import { AccountService as AccountApi } from '../../../core/api/api/account.service';
import { WebSessionDto } from '../../../core/api/model/webSessionDto';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlLoadingState } from '../../../ui/patterns/states';
import { FlButton } from '../../../ui/primitives/button';
import { FlIcon } from '../../../ui/primitives/icon';
import { FlTag } from '../../../ui/primitives/tag';
import { formatTimeSince } from '../../model/dns.models';

/** The browsers signed in to this account, and the way to sign one out from here. */
@Component({
  selector: 'app-account-sessions',
  imports: [FlAlert, FlPanel, FlLoadingState, FlButton, FlIcon, FlTag],
  providers: [provideIcons({ lucideBellRing })],
  template: `
    <fl-panel title="Signed-in browsers" [flush]="true">
      @if (others().length) {
        <button
          panelActions
          flButton
          size="sm"
          type="button"
          [disabled]="busy()"
          (click)="endOthers()"
          data-testid="end-others"
        >
          Sign out the others
        </button>
      }
      @if (error(); as e) {
        <div class="border-b border-fl-border-subtle p-4">
          <fl-alert tone="error" title="That did not work" data-testid="sessions-error">{{
            e
          }}</fl-alert>
        </div>
      }
      @if (sessions(); as list) {
        <ul class="m-0 list-none divide-y divide-fl-border-subtle p-0">
          @for (session of list; track session.id) {
            <li
              class="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
              data-testid="session"
            >
              <div class="min-w-0">
                <div class="fl-row">
                  <span class="text-fl-body-sm font-medium text-fl-ink">{{ session.device }}</span>
                  @if (session.current) {
                    <fl-tag>This browser</fl-tag>
                  }
                  @if (session.notifications) {
                    <fl-icon
                      name="lucideBellRing"
                      role="img"
                      aria-label="Shows notifications"
                      [attr.aria-hidden]="null"
                      data-testid="told"
                    />
                  }
                </div>
                <p class="m-0 text-fl-caption text-fl-ink-muted">
                  Last used {{ since(session.lastSeenAt) }} · signed in
                  {{ since(session.createdAt) }}
                </p>
              </div>
              @if (!session.current && session.notifications) {
                <button
                  flButton="ghost"
                  size="sm"
                  type="button"
                  [disabled]="busy()"
                  [attr.aria-label]="'Stop notifications on ' + session.device"
                  (click)="mute(session.id)"
                  data-testid="mute"
                >
                  Mute
                </button>
              }
              @if (!session.current) {
                <button
                  flButton="ghost"
                  size="sm"
                  type="button"
                  [disabled]="busy()"
                  [attr.aria-label]="'Sign out ' + session.device"
                  (click)="endOne(session.id)"
                  data-testid="end-one"
                >
                  Sign out
                </button>
              }
            </li>
          }
        </ul>
      } @else if (!error()) {
        <fl-loading-state [rows]="2" />
      }
    </fl-panel>
  `,
})
export class AccountSessionsComponent implements OnInit {
  private readonly api = inject(AccountApi);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly sessions = signal<WebSessionDto[] | null>(null);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly others = computed(() => (this.sessions() ?? []).filter((s) => !s.current));

  ngOnInit(): void {
    this.load();
  }

  protected since(at: string): string {
    return formatTimeSince(at).toLowerCase();
  }

  protected endOne(id: string): void {
    this.end(this.api.accountSessionsControllerEndOne(id));
  }

  protected mute(id: string): void {
    this.end(this.api.pushControllerTurnOffOther(id), 'Notifications are still on. Try again.');
  }

  protected endOthers(): void {
    this.end(this.api.accountSessionsControllerEndOthers());
  }

  private end(
    call: Observable<unknown>,
    otherwise = 'The browser is still signed in. Try again.',
  ): void {
    this.busy.set(true);
    this.error.set(null);
    call.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => this.load(),
      error: (err: { status?: number }) => {
        this.busy.set(false);
        // It was over before the button was pressed.
        if (err.status === 404) this.load();
        else this.error.set(otherwise);
      },
    });
  }

  private load(): void {
    this.api
      .accountSessionsControllerList()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (list) => {
          this.busy.set(false);
          this.sessions.set([...list].sort((a, b) => Number(b.current) - Number(a.current)));
        },
        error: () => {
          this.busy.set(false);
          this.error.set('The list of signed-in browsers could not be read.');
        },
      });
  }
}
