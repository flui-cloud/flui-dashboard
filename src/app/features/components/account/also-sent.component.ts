import { Component, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { provideIcons } from '@ng-icons/core';
import { lucideMail, lucidePlus, lucideUsers, lucideWebhook } from '@ng-icons/lucide';
import { CreateAlertDestinationDto } from '../../../core/api/model/createAlertDestinationDto';
import { AlsoSent, ToldAbout } from '../../../core/services/told-about';
import { ToastService } from '../../../shared/services/toast.service';
import { FlActionsMenu, MenuAction } from '../../../ui/overlays/actions-menu';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlCopyId } from '../../../ui/patterns/copy-id';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlButton } from '../../../ui/primitives/button';
import { FlIcon } from '../../../ui/primitives/icon';

const ICON: Record<AlsoSent['kind'], string> = {
  admins: 'lucideUsers',
  email: 'lucideMail',
  webhook: 'lucideWebhook',
};

/** Who else hears about the installation: its administrators, an address, another program. */
@Component({
  selector: 'app-also-sent',
  imports: [FormsModule, FlActionsMenu, FlAlert, FlButton, FlCopyId, FlIcon, FlPanel],
  providers: [provideIcons({ lucideMail, lucidePlus, lucideUsers, lucideWebhook })],
  template: `
    <fl-panel title="Also sent to" [flush]="true" data-testid="also-sent">
      <button
        panelActions
        flButton="ghost"
        size="sm"
        type="button"
        [attr.aria-expanded]="adding()"
        (click)="adding.set(!adding()); secret.set(null)"
        data-testid="also-add"
      >
        <fl-icon name="lucidePlus" [size]="14" /> Add
      </button>
      @if (adding()) {
        <form class="fl-told__form" (ngSubmit)="add()" data-testid="also-form">
          <span class="fl-select-wrap">
            <select class="fl-select" name="kind" aria-label="How" [(ngModel)]="kind">
              <option value="email">Email</option>
              <option value="webhook">Webhook</option>
            </select>
          </span>
          <div class="fl-input">
            <input
              name="target"
              aria-label="Address"
              autocomplete="off"
              [type]="kind === 'email' ? 'email' : 'url'"
              [placeholder]="kind === 'email' ? 'oncall@example.com' : 'https://'"
              [(ngModel)]="target"
            />
          </div>
          <button flButton="primary" type="submit" [disabled]="told.busy() || !target.trim()">
            Add
          </button>
        </form>
      }
      @if (secret(); as key) {
        <div class="p-4">
          <fl-alert tone="info" title="Copy the signing key now" data-testid="also-secret">
            Your program checks every message with it. Flui does not show it again.
            <fl-copy-id [value]="key" label="signing key" />
          </fl-alert>
        </div>
      }
      @if (told.unlisted()) {
        <div class="p-4">
          <fl-alert
            tone="warning"
            title="The other addresses could not be read. Open the page again."
            data-testid="unlisted"
          />
        </div>
      }
      <ul class="fl-rows">
        @for (one of told.alsoSent(); track one.key) {
          <li
            class="fl-told__line"
            [attr.data-key]="one.key"
            [attr.data-asked]="one.key === asked() || null"
            data-testid="also"
          >
            <fl-icon [name]="icons[one.kind]" [size]="18" />
            <span class="fl-told__about">
              {{ one.label }}
              @if (one.on && one.failed) {
                <span class="fl-told__hint fl-told__hint--wrong" [title]="one.failed"
                  >The last one did not arrive</span
                >
              }
            </span>
            <span class="fl-told__value">{{
              !one.on ? 'Off' : one.warnings ? 'Warnings too' : 'Only critical'
            }}</span>
            <fl-actions-menu
              [compact]="true"
              [label]="'Change ' + one.label"
              [items]="actionsOf(one)"
              (action)="act(one, $event)"
            />
          </li>
        }
      </ul>
    </fl-panel>
  `,
})
export class AlsoSentComponent {
  protected readonly told = inject(ToldAbout);
  private readonly toast = inject(ToastService);

  readonly asked = input<string | null>(null);

  protected readonly icons = ICON;
  protected readonly adding = signal(false);
  protected readonly secret = signal<string | null>(null);
  protected kind: CreateAlertDestinationDto.KindEnum = 'email';
  protected target = '';

  protected actionsOf(one: AlsoSent): MenuAction[] {
    const level = { id: 'level', label: one.warnings ? 'Only critical' : 'Warnings too' };
    if (one.kind === 'admins') return [level];
    return [
      ...(one.on ? [level, { id: 'test', label: 'Send a test' }] : []),
      { id: 'turn', label: one.on ? 'Turn off' : 'Turn on' },
      { id: 'remove', label: 'Remove', danger: true, separatorBefore: true },
    ];
  }

  protected async act(one: AlsoSent, action: string): Promise<void> {
    if (action === 'level') await this.told.warn(one, !one.warnings);
    else if (action === 'turn') await this.told.turn(one, !one.on);
    else if (action === 'remove') await this.told.remove(one);
    else {
      const { ok, said } = await this.told.test(one);
      if (ok) this.toast.showSuccess(said);
      else this.toast.showError(said);
    }
  }

  protected async add(): Promise<void> {
    const { added, secret } = await this.told.add({ kind: this.kind, target: this.target.trim() });
    if (!added) return;
    this.target = '';
    this.adding.set(false);
    this.secret.set(secret);
  }
}
