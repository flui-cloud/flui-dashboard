import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { provideIcons } from '@ng-icons/core';
import { lucideCheck, lucideCopy } from '@ng-icons/lucide';
import { ToastService } from '../../../shared/services/toast.service';
import {
  OwnServerClusterService,
  OwnServerInstallCommand,
} from '../../service/own-server-cluster.service';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlButton } from '../../../ui/primitives/button';
import { FlIcon } from '../../../ui/primitives/icon';
import { FlSpinner } from '../../../ui/primitives/spinner';

interface CreateOperationView {
  metadata?: Record<string, unknown> | null;
}

export function ownServerHostOf(operation: CreateOperationView | null | undefined): string | null {
  const config = operation?.metadata?.['clusterConfig'] as
    | { metadata?: { byos?: { host?: unknown } } }
    | undefined;
  const host = config?.metadata?.byos?.host;
  return typeof host === 'string' && host.trim() ? host.trim() : null;
}

@Component({
  selector: 'app-own-server-install-command',
  imports: [DatePipe, FlAlert, FlPanel, FlButton, FlIcon, FlSpinner],
  providers: [provideIcons({ lucideCheck, lucideCopy })],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <fl-panel title="Install command" data-testid="own-server-install-command">
      <div class="fl-stack">
        <p class="m-0">
          Run it as root on
          <span class="fl-mono">{{ host() ?? 'the server' }}</span>. The cluster comes up from there
          by itself.
        </p>
        @if (issued(); as issuedCommand) {
          <pre
            class="fl-mono m-0 overflow-x-auto whitespace-pre-wrap break-all rounded-fl-md border border-fl-border bg-fl-surface-subtle p-3"
            data-testid="own-server-command"
            >{{ issuedCommand.command }}</pre>
          <div class="flex flex-wrap items-center gap-2">
            <button flButton size="sm" type="button" (click)="copy(issuedCommand.command)">
              <fl-icon [name]="copied() ? 'lucideCheck' : 'lucideCopy'" [size]="14" />
              {{ copied() ? 'Copied' : 'Copy command' }}
            </button>
            <button
              flButton="ghost"
              size="sm"
              type="button"
              [disabled]="loading()"
              (click)="issue()"
            >
              New command
            </button>
            <span class="text-fl-body-sm text-fl-ink-muted">
              Single-use, valid until {{ issuedCommand.expiresAt | date: 'shortTime' }}.
            </span>
          </div>
        } @else {
          <div>
            <button
              flButton="primary"
              size="sm"
              type="button"
              data-testid="own-server-show-command"
              [disabled]="loading()"
              (click)="issue()"
            >
              @if (loading()) {
                <fl-spinner label="Preparing the command" />
              }
              Show the install command
            </button>
          </div>
        }
        @if (error(); as message) {
          <fl-alert tone="error" title="No install command">{{ message }}</fl-alert>
        }
      </div>
    </fl-panel>
  `,
})
export class OwnServerInstallCommandComponent {
  private readonly ownServer = inject(OwnServerClusterService);
  private readonly toast = inject(ToastService);

  readonly clusterId = input.required<string>();
  readonly host = input<string | null>(null);

  protected readonly issued = signal<OwnServerInstallCommand | null>(null);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly copied = signal(false);

  async issue(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      this.issued.set(await this.ownServer.installCommand(this.clusterId()));
    } catch (err) {
      const e = err as { error?: { message?: string }; message?: string } | null;
      this.error.set(e?.error?.message || e?.message || 'The install command could not be issued.');
    } finally {
      this.loading.set(false);
    }
  }

  async copy(command: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(command);
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 1500);
    } catch {
      this.toast.showError('Could not copy to clipboard');
    }
  }
}
