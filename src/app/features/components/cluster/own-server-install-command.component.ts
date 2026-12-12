import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { provideIcons } from '@ng-icons/core';
import { lucideCheck, lucideCircleCheck, lucideCopy } from '@ng-icons/lucide';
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
    { metadata?: { byos?: { host?: unknown } } } | undefined;
  const host = config?.metadata?.byos?.host;
  return typeof host === 'string' && host.trim() ? host.trim() : null;
}

export function installDeadlineOf(
  operation: CreateOperationView | null | undefined,
): string | null {
  const deadline = operation?.metadata?.['installCommandDeadline'];
  return typeof deadline === 'string' ? deadline : null;
}

const COMMAND_BOX =
  'fl-mono mb-0 overflow-x-auto whitespace-pre-wrap break-all rounded-fl-md border border-fl-border bg-fl-surface-subtle';

@Component({
  selector: 'app-own-server-install-command',
  imports: [DatePipe, FlAlert, FlPanel, FlButton, FlIcon, FlSpinner],
  providers: [provideIcons({ lucideCheck, lucideCircleCheck, lucideCopy })],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <fl-panel title="Install on your server" data-testid="own-server-install-command">
      @if (installing()) {
        <p class="m-0 flex items-center gap-2" data-testid="own-server-installing">
          <fl-icon name="lucideCircleCheck" class="text-fl-success" />
          <span>
            <span class="fl-mono">{{ serverLabel() }}</span> has the command and is installing. This
            page follows it to the end.
          </span>
        </p>
      } @else {
        <div class="fl-stack">
          <p class="m-0" data-testid="own-server-wait">
            Flui waits
            @if (deadline(); as until) {
              until {{ until | date: 'shortTime' }}
            }
            for one command on <span class="fl-mono">{{ serverLabel() }}</span>. Nothing is
            installed before it runs.
          </p>

          <ol class="m-0 flex flex-col gap-3 pl-5" data-testid="own-server-steps">
            @if (fromComputer()) {
              <li>
                Open a terminal on your computer.
                <span class="block text-fl-body-sm text-fl-ink-muted">
                  Terminal on macOS and Linux, PowerShell on Windows.
                </span>
              </li>
            }
            <li>
              {{
                fromComputer()
                  ? 'Copy this command, paste it in the terminal and press Enter.'
                  : 'Copy this command and run it on the server as root.'
              }}
              @if (issued(); as issuedCommand) {
                <pre [class]="commandBox + ' mt-2 p-3'" data-testid="own-server-command">{{
                  shown()
                }}</pre>
                <div class="mt-2 flex flex-wrap items-center gap-2">
                  <button flButton size="sm" type="button" (click)="copy(shown())">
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
                    Works once, until {{ validUntil() | date: 'shortTime' }}.
                  </span>
                </div>
                @if (fromComputer()) {
                  <span class="mt-2 block text-fl-body-sm text-fl-ink-muted">
                    It asks for the server's password, or uses the SSH key you gave your provider
                    when you ordered it. If your provider gave you a user other than root, write it
                    in place of root.
                  </span>
                }
              } @else {
                <div class="mt-2">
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
                    Show the command
                  </button>
                </div>
              }
            </li>
            <li>Come back here. This page moves on by itself once the server has the command.</li>
          </ol>

          @if (issued()?.remoteCommand) {
            <div class="text-fl-body-sm">
              <button
                type="button"
                class="fl-link"
                [attr.aria-expanded]="otherWaysOpen()"
                aria-controls="own-server-other-ways"
                data-testid="own-server-other-ways-toggle"
                (click)="otherWaysOpen.set(!otherWaysOpen())"
              >
                {{ otherWaysOpen() ? 'Hide other ways' : 'Other ways to run it' }}
              </button>
            </div>
            @if (otherWaysOpen()) {
              <div
                id="own-server-other-ways"
                class="fl-stack text-fl-body-sm"
                data-testid="own-server-other-ways"
              >
                <div>
                  Already on the server, or in your provider's web console, as root:
                  <pre [class]="commandBox + ' mt-1 p-2'">{{ issued()!.command }}</pre>
                </div>
                <div>
                  With the Flui CLI, which opens the server with your SSH access:
                  <pre [class]="commandBox + ' mt-1 p-2'">{{ cliCommand() }}</pre>
                </div>
              </div>
            }
          }

          @if (error(); as message) {
            <fl-alert tone="error" title="No install command">{{ message }}</fl-alert>
          }
        </div>
      }
    </fl-panel>
  `,
})
export class OwnServerInstallCommandComponent {
  private readonly ownServer = inject(OwnServerClusterService);
  private readonly toast = inject(ToastService);

  readonly clusterId = input.required<string>();
  readonly clusterName = input.required<string>();
  readonly host = input<string | null>(null);
  /** When the creation stops waiting for the command (ISO 8601), if the API says. */
  readonly deadline = input<string | null>(null);
  /** The server has fetched the command. */
  readonly installing = input(false);

  protected readonly commandBox = COMMAND_BOX;
  protected readonly issued = signal<OwnServerInstallCommand | null>(null);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly copied = signal(false);
  protected readonly otherWaysOpen = signal(false);

  protected readonly serverLabel = computed(() => this.host() ?? 'your server');
  /** Run from the person's computer over SSH whenever the API offers that form. */
  protected readonly fromComputer = computed(() => {
    const issued = this.issued();
    return issued ? !!issued.remoteCommand : !!this.host();
  });
  protected readonly shown = computed(() => {
    const issued = this.issued();
    return issued ? (issued.remoteCommand ?? issued.command) : '';
  });
  protected readonly cliCommand = computed(
    () => `flui cluster install-command ${this.clusterName()} --run`,
  );
  protected readonly validUntil = computed(() => {
    const expires = this.issued()?.expiresAt ?? null;
    const deadline = this.deadline();
    if (!expires || !deadline) return expires ?? deadline;
    return Date.parse(deadline) < Date.parse(expires) ? deadline : expires;
  });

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
