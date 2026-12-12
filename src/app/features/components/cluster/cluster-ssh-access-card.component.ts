import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import {
  SshAccessChange,
  SshAccessNode,
  SshAccessService,
  SshAccessView,
} from '../../service/ssh-access.service';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlTable } from '../../../ui/patterns/table';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlField } from '../../../ui/patterns/field';
import { FlButton } from '../../../ui/primitives/button';
import { FlSpinner } from '../../../ui/primitives/spinner';
import { FlStatus, StatusTone } from '../../../ui/primitives/status';
import { CanDirective } from '../../../core/directives/can.directive';
import { ConfirmService } from '../../../ui/overlays/confirm';

const PRIVATE_KEY = /PRIVATE KEY/;
const KEY_START =
  /^(ssh-(ed25519|rsa)|ecdsa-sha2-nistp\d+|sk-(ssh-ed25519|ecdsa-sha2-nistp256)@openssh\.com)\s/;

function messageOf(error: unknown): string {
  if (error instanceof HttpErrorResponse) {
    const message = (error.error as { message?: string | string[] } | null)?.message;
    if (Array.isArray(message)) return message.join(' ');
    if (message) return message;
  }
  return 'Flui could not complete the request.';
}

@Component({
  selector: 'app-cluster-ssh-access-card',
  imports: [FlPanel, FlTable, FlAlert, FlField, FlButton, FlSpinner, FlStatus, CanDirective],
  host: { class: 'block' },
  template: `
    <fl-panel title="SSH access" [flush]="true" data-testid="ssh-access-card">
      <div panelActions class="fl-row">
        @if (view(); as v) {
          <fl-status [tone]="passwordTone(v)" [label]="passwordLabel(v)" />
          @if (v.passwordLogin === 'off') {
            <button
              *fluiCan="'cluster:manage'"
              flButton="ghost"
              size="sm"
              type="button"
              [disabled]="busy()"
              (click)="passwordsBackOn()"
            >
              Turn passwords back on
            </button>
          }
        }
      </div>

      <div class="flex flex-col gap-3 px-4 py-3">
        <p class="m-0 text-sm">
          @if (directKey()) {
            Your own key logs you in directly, with or without Flui.
          } @else {
            <code class="fl-mono">flui ssh {{ clusterName() }}/{{ firstServer() }}</code>
            is the way in.
          }
          <button
            flButton="ghost"
            size="sm"
            type="button"
            data-testid="ssh-access-how"
            [attr.aria-expanded]="showHow()"
            (click)="showHow.set(!showHow())"
          >
            How to get in
          </button>
        </p>
        @if (showHow()) {
          <ol
            class="m-0 flex list-decimal flex-col gap-1 pl-5 text-sm text-fl-ink-secondary"
            data-testid="ssh-access-ways"
          >
            @if (directKey()) {
              <li>
                Your own key:
                <code class="fl-mono">ssh root&#64;&lt;server address&gt;</code>, or the account you
                log in with.
              </li>
              <li>
                <code class="fl-mono">flui ssh {{ clusterName() }}/&lt;server&gt;</code>, with a
                certificate Flui signs for a few minutes.
              </li>
            } @else if (view()?.ownServers) {
              <li>
                <code class="fl-mono">flui ssh {{ clusterName() }}/&lt;server&gt;</code>, through
                Flui's control: SSH on these servers answers only the control.
              </li>
            } @else {
              <li>
                <code class="fl-mono">flui ssh {{ clusterName() }}/&lt;server&gt;</code>.
              </li>
              <li>Your personal key, wherever SSH is open to you.</li>
            }
            <li>The provider's console, with the server's root password.</li>
          </ol>
        }
      </div>

      @if (loading()) {
        <div class="px-4 pb-4"><fl-spinner label="Reading the servers" /> Reading the servers…</div>
      } @else if (loadError()) {
        <div class="px-4 pb-4">
          <fl-alert tone="error" title="Could not read the servers">{{ loadError() }}</fl-alert>
        </div>
      } @else if (view(); as v) {
        <div class="fl-table-wrap">
          <table flTable density="dense">
            <thead>
              <tr>
                <th scope="col">Server</th>
                @if (v.ownServers) {
                  <th scope="col">SSH from</th>
                }
                <th scope="col">Password login</th>
                <th scope="col">Personal keys</th>
              </tr>
            </thead>
            <tbody>
              @for (n of v.nodes; track n.name) {
                <tr>
                  <td class="fl-mono">{{ n.name }}</td>
                  @if (n.reachable) {
                    @if (v.ownServers) {
                      <td><fl-status [tone]="fromTone(n)" [label]="fromLabel(n)" /></td>
                    }
                    <td><fl-status [tone]="nodeTone(n)" [label]="nodeLabel(n)" /></td>
                    <td [class.text-fl-ink-muted]="!usableKeys(n).length">{{ keysLabel(n) }}</td>
                  } @else {
                    <td [attr.colspan]="v.ownServers ? 3 : 2" class="text-fl-ink-muted">
                      {{ n.problem }}
                    </td>
                  }
                </tr>
              }
            </tbody>
          </table>
        </div>

        @if (failures().length) {
          <div class="px-4 pt-3">
            <fl-alert tone="error" title="Not changed everywhere" data-testid="ssh-access-failures">
              @for (f of failures(); track f.name) {
                <div>
                  <span class="fl-mono">{{ f.name }}</span>: {{ f.problem }}
                </div>
              }
            </fl-alert>
          </div>
        }

        @if (v.passwordLogin !== 'off') {
          <div
            *fluiCan="'cluster:manage'"
            class="flex flex-col gap-3 px-4 py-3"
            data-testid="ssh-access-guide"
          >
            <p class="m-0 text-sm text-fl-ink-secondary">
              Passwords let anyone on the internet try to guess their way in. Add your key, then
              turn them off.
            </p>
            @if (adding()) {
              <fl-field
                label="Your public key"
                for="ssh-access-key"
                hint="The line in the file that ends in .pub, such as ~/.ssh/id_ed25519.pub."
                [error]="keyError()"
              >
                <textarea
                  id="ssh-access-key"
                  class="fl-textarea fl-mono"
                  rows="3"
                  placeholder="ssh-ed25519 AAAA… you@laptop"
                  [value]="keyText()"
                  (input)="keyText.set($any($event.target).value)"
                ></textarea>
              </fl-field>
              <div class="fl-row">
                <button flButton="primary" type="button" [disabled]="busy()" (click)="addKey()">
                  @if (busy()) {
                    <fl-spinner label="Adding" />
                  }
                  Add to every server
                </button>
                <button
                  flButton="ghost"
                  type="button"
                  [disabled]="busy()"
                  (click)="adding.set(false)"
                >
                  Cancel
                </button>
              </div>
            } @else {
              <div class="fl-row">
                <button
                  flButton
                  type="button"
                  data-testid="ssh-access-add-key"
                  [disabled]="busy()"
                  (click)="adding.set(true)"
                >
                  1. Add your key
                </button>
                <button
                  flButton="primary"
                  type="button"
                  data-testid="ssh-access-passwords-off"
                  [disabled]="busy() || !anyReadable(v)"
                  (click)="passwordsOff(v)"
                >
                  @if (busy()) {
                    <fl-spinner label="Turning passwords off" />
                  }
                  2. Turn passwords off
                </button>
              </div>
            }
          </div>
        }
      }
    </fl-panel>
  `,
})
export class ClusterSshAccessCardComponent {
  private readonly access = inject(SshAccessService);
  private readonly confirm = inject(ConfirmService);

  readonly clusterId = input.required<string | null>();
  readonly clusterName = input.required<string>();

  readonly view = signal<SshAccessView | null>(null);
  readonly loading = signal(false);
  readonly loadError = signal<string | null>(null);
  readonly busy = signal(false);
  readonly showHow = signal(false);
  readonly adding = signal(false);
  readonly keyText = signal('');
  readonly keyError = signal<string | null>(null);
  readonly failures = signal<{ name: string; problem: string }[]>([]);

  protected readonly firstServer = computed(() => this.view()?.nodes[0]?.name ?? '<server>');
  protected readonly directKey = computed(() => {
    const v = this.view();
    return !!v?.ownServers && !v.nodes.some((n) => n.sshFrom === 'flui-only');
  });

  constructor() {
    effect(() => {
      const id = this.clusterId();
      if (id) this.load(id);
    });
  }

  private load(id: string): void {
    this.loading.set(true);
    this.loadError.set(null);
    this.access.get(id).subscribe({
      next: (v) => {
        this.view.set(v);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loadError.set(messageOf(error));
        this.loading.set(false);
      },
    });
  }

  private after(change: SshAccessChange): void {
    this.failures.set(
      change.nodes
        .filter((n) => n.outcome === 'failed')
        .map((n) => ({ name: n.name, problem: n.problem ?? 'Not changed.' })),
    );
    this.busy.set(false);
    const id = this.clusterId();
    if (id) this.load(id);
  }

  private failed(error: unknown): void {
    this.failures.set([{ name: this.clusterName(), problem: messageOf(error) }]);
    this.busy.set(false);
  }

  addKey(): void {
    const id = this.clusterId();
    const key = this.keyText().trim();
    if (!id) return;
    if (PRIVATE_KEY.test(key)) {
      this.keyError.set(
        'That is a private key, which never leaves your computer. Paste the public one, from the .pub file.',
      );
      return;
    }
    if (!KEY_START.test(key)) {
      this.keyError.set('Paste the whole line, starting with ssh-ed25519, ssh-rsa or ecdsa-.');
      return;
    }
    this.keyError.set(null);
    this.busy.set(true);
    this.access.addKey(id, key).subscribe({
      next: (change) => {
        this.adding.set(false);
        this.keyText.set('');
        this.after(change);
      },
      error: (error: unknown) => {
        this.keyError.set(messageOf(error));
        this.busy.set(false);
      },
    });
  }

  async passwordsOff(v: SshAccessView): Promise<void> {
    const id = this.clusterId();
    if (!id) return;
    const bare = v.withoutPersonalKey;
    const way = this.directKey()
      ? 'Your own key and flui ssh keep working.'
      : 'flui ssh is the way in; your key works wherever SSH is open to you.';
    const ok = await this.confirm.confirm({
      title: 'Turn SSH passwords off',
      body: bare.length
        ? `${bare.join(', ')} accept no personal key: once passwords are off, only Flui and the provider's console get in there. ${way} The console still takes the root password.`
        : `SSH on these servers stops accepting passwords. ${way} The provider's console still takes the root password. A server Flui cannot log back into puts its previous setting back on its own.`,
      confirmLabel: bare.length ? 'Turn off without a key' : 'Turn passwords off',
      destructive: bare.length > 0,
    });
    if (!ok) return;
    this.busy.set(true);
    this.access.setPasswordLogin(id, false, bare.length > 0).subscribe({
      next: (change) => this.after(change),
      error: (error: unknown) => this.failed(error),
    });
  }

  async passwordsBackOn(): Promise<void> {
    const id = this.clusterId();
    if (!id) return;
    const ok = await this.confirm.confirm({
      title: 'Turn SSH passwords back on',
      body: "Flui removes its rule, so each server's own SSH setting applies again. If it allows passwords, anyone on the internet can try to guess their way in.",
      confirmLabel: 'Turn back on',
    });
    if (!ok) return;
    this.busy.set(true);
    this.access.setPasswordLogin(id, true).subscribe({
      next: (change) => this.after(change),
      error: (error: unknown) => this.failed(error),
    });
  }

  anyReadable(v: SshAccessView): boolean {
    return v.nodes.some((n) => n.reachable);
  }

  usableKeys(n: SshAccessNode) {
    return n.personalKeys.filter((k) => k.usable);
  }

  keysLabel(n: SshAccessNode): string {
    const keys = this.usableKeys(n);
    return keys.length ? keys.map((k) => k.comment ?? k.fingerprint).join(', ') : 'None';
  }

  passwordLabel(v: SshAccessView): string {
    if (v.passwordLogin === 'off') return 'Passwords off';
    if (v.passwordLogin === 'on') return 'Passwords on';
    if (v.passwordLogin === 'mixed') return 'Passwords on some servers';
    return 'Not read';
  }

  passwordTone(v: SshAccessView): StatusTone {
    if (v.passwordLogin === 'off') return 'success';
    if (v.passwordLogin === 'unknown') return 'neutral';
    return 'warning';
  }

  fromLabel(n: SshAccessNode): string {
    if (n.sshFrom === 'flui-only') return 'Flui only';
    if (n.sshFrom === 'everyone') return 'Everyone';
    return 'Unknown';
  }

  fromTone(n: SshAccessNode): StatusTone {
    if (n.sshFrom === 'flui-only') return 'success';
    return 'neutral';
  }

  nodeLabel(n: SshAccessNode): string {
    if (n.passwordLogin === 'off') return 'Off';
    if (n.passwordLogin === 'on') return 'On';
    return 'Unknown';
  }

  nodeTone(n: SshAccessNode): StatusTone {
    if (n.passwordLogin === 'off') return 'success';
    if (n.passwordLogin === 'on') return 'warning';
    return 'neutral';
  }
}
