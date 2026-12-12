import { Component, computed, inject, input, output, signal } from '@angular/core';
import { Clipboard } from '@angular/cdk/clipboard';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';
import { provideIcons } from '@ng-icons/core';
import { lucideCheck, lucideCopy } from '@ng-icons/lucide';
import { SshAccessNode } from '../../service/ssh-access.service';
import { FlButton } from '../../../ui/primitives/button';
import { FlIcon } from '../../../ui/primitives/icon';

export function ownKeyCommand(node: SshAccessNode): string | null {
  if (!node.address || !node.user) return null;
  const port = node.port && node.port !== 22 ? `-p ${node.port} ` : '';
  return `ssh ${port}${node.user}@${node.address}`;
}

export const fluiSshCommand = (cluster: string, node: SshAccessNode) =>
  `flui ssh ${cluster}/${node.name}`;

/** The ways into one server from the person's own computer, most direct first. */
@Component({
  selector: 'app-server-ways-in',
  imports: [NgTemplateOutlet, RouterLink, FlButton, FlIcon],
  providers: [provideIcons({ lucideCheck, lucideCopy })],
  host: { class: 'block' },
  template: `
    <ol class="m-0 flex list-none flex-col gap-4 p-0" data-testid="ways-in">
      @if (keyCommand(); as command) {
        <li class="flex flex-col gap-1" data-testid="way-own-key">
          <span class="text-sm font-medium">Your own key</span>
          <span class="text-fl-body-sm text-fl-ink-muted">
            @if (keyOpen()) {
              From any computer that holds the key you added.
            } @else {
              Only from an address this server's firewall lets in.
            }
          </span>
          <ng-container
            *ngTemplateOutlet="line; context: { $implicit: command, name: 'own-key' }"
          />
        </li>
      } @else if (ownServers() && node().sshFrom === 'everyone') {
        <li class="flex flex-col gap-1" data-testid="way-own-key">
          <span class="text-sm font-medium">Your own key</span>
          <span class="text-fl-body-sm text-fl-ink-muted">
            Add yours to this cluster and try it, then it logs you in with or without Flui.
          </span>
          <a class="text-fl-body-sm" [routerLink]="['/cluster', clusterId(), 'security']">
            Add your key
          </a>
        </li>
      }

      <li class="flex flex-col gap-1" data-testid="way-flui-ssh">
        <span class="text-sm font-medium">flui ssh</span>
        <span class="text-fl-body-sm text-fl-ink-muted">
          On the computer that keeps this installation's SSH key, usually the one Flui was installed
          from: it signs a certificate for a few minutes.
          @if (node().sshFrom === 'flui-only') {
            SSH on this server answers only Flui's control.
          }
        </span>
        <ng-container
          *ngTemplateOutlet="line; context: { $implicit: fluiCommand(), name: 'flui-ssh' }"
        />
      </li>

      @if (browserTerminal()) {
        <li class="flex flex-col gap-1" data-testid="way-browser">
          <span class="text-sm font-medium">In the browser</span>
          <span class="text-fl-body-sm text-fl-ink-muted">
            Turned on for this installation by its operator.
          </span>
          <div>
            <button
              flButton
              size="sm"
              type="button"
              [disabled]="!node().address"
              (click)="openInBrowser.emit()"
            >
              Open a shell here
            </button>
          </div>
        </li>
      }

      <li class="flex flex-col gap-1" data-testid="way-console">
        <span class="text-sm font-medium">Your provider's console</span>
        <span class="text-fl-body-sm text-fl-ink-muted">
          With the server's root password, when nothing else answers.
        </span>
      </li>
    </ol>

    <ng-template #line let-command let-name="name">
      <div class="fl-row">
        <pre
          class="fl-mono m-0 min-w-0 flex-1 overflow-auto whitespace-pre-wrap break-all rounded-fl-md border border-fl-border bg-fl-surface-subtle px-3 py-2"
          [attr.data-testid]="'command-' + name"
          >{{ command }}</pre>
        <button
          flButton="ghost"
          size="sm"
          type="button"
          [iconOnly]="true"
          [attr.aria-label]="'Copy ' + command"
          (click)="copy(command)"
        >
          <fl-icon [name]="copied() === command ? 'lucideCheck' : 'lucideCopy'" [size]="14" />
        </button>
      </div>
    </ng-template>
  `,
})
export class ServerWaysInComponent {
  private readonly clipboard = inject(Clipboard);

  readonly clusterId = input.required<string>();
  readonly clusterName = input.required<string>();
  readonly ownServers = input.required<boolean>();
  readonly node = input.required<SshAccessNode>();
  readonly browserTerminal = input(false);
  readonly openInBrowser = output<void>();

  protected readonly copied = signal<string | null>(null);

  protected readonly keyOpen = computed(
    () => this.ownServers() && this.node().sshFrom === 'everyone',
  );
  protected readonly keyCommand = computed(() => {
    const n = this.node();
    if (!n.personalKeys.some((k) => k.usable)) return null;
    if (this.ownServers() && n.sshFrom === 'flui-only') return null;
    return ownKeyCommand(n);
  });
  protected readonly fluiCommand = computed(() => fluiSshCommand(this.clusterName(), this.node()));

  protected copy(text: string): void {
    if (!this.clipboard.copy(text)) return;
    this.copied.set(text);
    setTimeout(() => this.copied.set(null), 1500);
  }
}
