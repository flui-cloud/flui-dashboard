import { Component, DestroyRef, computed, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { provideIcons } from '@ng-icons/core';
import { lucideFingerprint, lucideKeyRound, lucidePlus } from '@ng-icons/lucide';
import { PAGE_NAVIGATOR } from '../../../core/utils/page-navigator';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlButton } from '../../../ui/primitives/button';
import { FlIcon } from '../../../ui/primitives/icon';
import { FlStatus } from '../../../ui/primitives/status';
import {
  AccountOverview,
  AccountService,
  accountErrorMessage,
} from '../../service/account.service';

/** The phones, computers and keys that confirm it is the person, after the password. */
@Component({
  selector: 'app-account-devices',
  imports: [FormsModule, NgTemplateOutlet, FlAlert, FlPanel, FlButton, FlIcon, FlStatus],
  providers: [provideIcons({ lucideFingerprint, lucideKeyRound, lucidePlus })],
  template: `
    <ng-template #confirm let-device>
      <form
        class="fl-device__more fl-row"
        (ngSubmit)="device ? remove(device) : add()"
        data-testid="confirm-form"
      >
        <div class="fl-input flex-1">
          <input
            type="password"
            name="password"
            aria-label="Current password"
            placeholder="Current password"
            autocomplete="current-password"
            [(ngModel)]="password"
          />
        </div>
        <button
          [flButton]="device ? 'danger' : 'primary'"
          type="submit"
          [disabled]="busy() || !password"
        >
          {{ device ? 'Remove' : 'Continue' }}
        </button>
        <button flButton="ghost" type="button" (click)="ask(null)">Cancel</button>
      </form>
    </ng-template>

    <fl-panel title="Fingerprint, face or PIN" [flush]="true" data-testid="devices-card">
      <fl-status
        panelActions
        [tone]="devices().length ? 'success' : 'neutral'"
        [label]="devices().length ? 'On' : 'Off'"
      />
      @if (error()) {
        <div class="p-4">
          <fl-alert tone="error" title="That did not work" data-testid="device-error">{{
            error()
          }}</fl-alert>
        </div>
      }
      <ul class="fl-rows">
        @for (device of devices(); track device.id) {
          <li class="fl-device" data-testid="device">
            <span class="fl-device__icon" data-tone="on">
              <fl-icon
                [name]="device.kind === 'passkey' ? 'lucideKeyRound' : 'lucideFingerprint'"
                [size]="20"
              />
            </span>
            <span class="fl-device__text">
              {{ device.name || 'Unnamed' }}
              @if (device.kind === 'passkey') {
                <span class="fl-row-link__note block">Signs in without a password</span>
              }
            </span>
            @if (asking() !== device.id) {
              <button flButton="ghost" type="button" (click)="ask(device.id)">Remove</button>
            } @else {
              <ng-container
                [ngTemplateOutlet]="confirm"
                [ngTemplateOutletContext]="{ $implicit: device }"
              />
            }
          </li>
        }
        @if (overview().security.password) {
          <li class="fl-device">
            <span class="fl-device__icon"><fl-icon name="lucidePlus" [size]="20" /></span>
            <span class="fl-device__text">This device</span>
            @if (asking() !== NEW) {
              <button
                flButton="primary"
                type="button"
                [disabled]="busy()"
                (click)="ask(NEW)"
                data-testid="add-device"
              >
                Add
              </button>
            } @else {
              <ng-container
                [ngTemplateOutlet]="confirm"
                [ngTemplateOutletContext]="{ $implicit: null }"
              />
            }
          </li>
        }
      </ul>
    </fl-panel>
  `,
})
export class AccountDevicesComponent {
  private readonly account = inject(AccountService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly navigate = inject(PAGE_NAVIGATOR);

  readonly overview = input.required<AccountOverview>();
  readonly changed = output<void>();

  protected readonly asking = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly NEW = 'new';
  protected password = '';

  protected readonly devices = computed(() => [
    ...this.overview().security.securityKeys.map((key) => ({ ...key, kind: 'device' as const })),
    ...this.overview().security.passkeys.map((key) => ({ ...key, kind: 'passkey' as const })),
  ]);

  ask(what: string | null): void {
    this.password = '';
    this.error.set(null);
    this.asking.set(what);
  }

  add(): void {
    if (!this.password) return;
    this.busy.set(true);
    this.error.set(null);
    this.account
      .addDevice(this.password)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ url }) => this.navigate(url),
        error: (err: unknown) => this.failed(err, 'This device could not be added.'),
      });
  }

  remove(device: { id: string; kind: 'device' | 'passkey' }): void {
    if (!this.password) return;
    this.busy.set(true);
    this.error.set(null);
    const call =
      device.kind === 'passkey'
        ? this.account.removePasskey(device.id, this.password)
        : this.account.removeSecurityKey(device.id, this.password);
    call.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.busy.set(false);
        this.ask(null);
        this.changed.emit();
      },
      error: (err: unknown) => this.failed(err, 'This device could not be removed.'),
    });
  }

  private failed(err: unknown, fallback: string): void {
    this.busy.set(false);
    this.error.set(accountErrorMessage(err, fallback));
  }
}
