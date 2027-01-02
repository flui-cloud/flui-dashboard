import { Clipboard } from '@angular/cdk/clipboard';
import { CdkTrapFocus } from '@angular/cdk/a11y';
import { Component, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { provideIcons } from '@ng-icons/core';
import { lucideCheck, lucideCopy, lucideX } from '@ng-icons/lucide';
import { firstValueFrom } from 'rxjs';
import { FlButton } from '../../../ui/primitives/button';
import { FlIcon } from '../../../ui/primitives/icon';
import { FlSpinner } from '../../../ui/primitives/spinner';
import { OwnServerClusterService } from '../../service/own-server-cluster.service';
import { CopiesService } from '../../stacks/data/copies.service';
import { HeldInstance } from '../../stacks/data/held-instances';
import { HeldInstancesList } from '../../stacks/ui/held-instances-list';
import { LostApplicationDto } from '../../../core/api/model/lostApplicationDto';
import { LostApplicationsDto } from '../../../core/api/model/lostApplicationsDto';
import { SshAccessService, SshAccessView } from '../../service/ssh-access.service';

/** Servers no key of the person opens and whose SSH refuses passwords: once given back, only the provider console gets in. */
export function lockedOnceGivenBack(view: SshAccessView | null): string[] {
  if (!view) return [];
  return view.nodes
    .filter((n) => view.withoutPersonalKey.includes(n.name) && n.passwordLogin === 'off')
    .map((n) => n.name);
}

@Component({
  selector: 'app-cluster-delete-dialog',
  imports: [CdkTrapFocus, FlButton, FlIcon, FlSpinner, HeldInstancesList, RouterLink],
  providers: [provideIcons({ lucideX, lucideCopy, lucideCheck })],
  template: `
    <div
      class="fl-backdrop fixed inset-0 z-50 flex items-center justify-center p-4"
      cdkTrapFocus
      [cdkTrapFocusAutoCapture]="true"
      (click)="cancelled.emit()"
      (keydown.escape)="!deleting() && cancelled.emit()"
    >
      <div
        class="fl-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="cluster-delete-title"
        (click)="$event.stopPropagation()"
      >
        <header class="fl-dialog__header">
          <h2 class="fl-dialog__title" id="cluster-delete-title">
            {{ failed() ? 'Finish deleting' : 'Delete' }} {{ name() }}
          </h2>
          <button
            type="button"
            class="fl-dialog__close"
            aria-label="Close"
            [disabled]="deleting()"
            (click)="cancelled.emit()"
          >
            <fl-icon name="lucideX" />
          </button>
        </header>
        <div class="fl-dialog__body">
          @if (failed()) {
            <p data-testid="delete-failed">
              The last attempt stopped: {{ reason() || 'the provider gave no reason.' }}
            </p>
            <p>Trying again deletes what is left.</p>
            <p class="text-fl-ink-muted" data-testid="remove-anyway-explained">
              @if (ownServers()) {
                If a server can no longer be reached, remove the cluster from Flui anyway and give
                that server back by hand.
              } @else {
                If it keeps failing, remove the cluster from Flui anyway. Whatever stays at your
                provider may still be billed: Flui tells you what to check.
              }
            </p>
          } @else if (ownServers()) {
            <p data-testid="give-back-summary">
              This removes the cluster and everything on it, Workspaces and their files included.
              Your servers stay yours: Flui gives each one back, cleared of the cluster and of
              Flui's own access. Your keys, users and packages stay.
            </p>
            @if (locked().length > 0) {
              <p class="text-fl-warning" data-testid="give-back-locked">
                No key of yours opens {{ locked().join(', ') }}, and SSH there refuses passwords.
                Add your key under Security first, or only your provider's console will get you in.
              </p>
            }
          } @else {
            <p>
              This removes the cluster, its nodes and everything on it, Workspaces and their files
              included. It cannot be undone.
            </p>
          }
          @if (applications(); as apps) {
            @if (apps.total > 0) {
              <div class="fl-stack" data-testid="cluster-applications">
                <p [class.text-fl-warning]="apps.withoutBackup > 0">
                  {{ lost(apps) }}
                </p>
                <div class="text-fl-body-sm">
                  <button
                    type="button"
                    class="fl-link"
                    [attr.aria-expanded]="appsOpen()"
                    aria-controls="lost-applications"
                    data-testid="cluster-applications-toggle"
                    (click)="appsOpen.set(!appsOpen())"
                  >
                    {{ appsOpen() ? 'Hide' : 'Show' }} applications
                  </button>
                </div>
                @if (appsOpen()) {
                  <ul id="lost-applications" class="m-0 max-h-48 list-none overflow-auto p-0">
                    @for (app of apps.listed; track app.id) {
                      <li class="flex justify-between gap-3 py-1 text-fl-body-sm">
                        <a class="fl-link truncate" [routerLink]="['/apps/applications', app.id]">
                          {{ app.name }}
                        </a>
                        <span
                          class="shrink-0"
                          [class.text-fl-warning]="app.holdsData && !app.lastBackupAt"
                          [class.text-fl-ink-muted]="!app.holdsData || app.lastBackupAt"
                          >{{ backupOf(app) }}</span
                        >
                      </li>
                    }
                    @if (apps.hidden > 0) {
                      <li class="py-1 text-fl-body-sm text-fl-ink-muted">
                        And {{ apps.hidden }} you cannot see.
                      </li>
                    }
                  </ul>
                  <p class="text-fl-body-sm text-fl-ink-muted">
                    To back one up or move it, open it before you delete.
                  </p>
                }
              </div>
            }
          } @else if (applicationsUnread()) {
            <p class="text-fl-warning" data-testid="cluster-applications-unread">
              Its applications could not be read. Any that run here are lost too, with their data.
            </p>
          }
          @if (instances(); as held) {
            @if (held.length > 0) {
              <div class="fl-stack" data-testid="cluster-instances">
                <p class="text-fl-warning">
                  {{
                    held.length === 1
                      ? 'This temporary instance is lost too, with the data inside it:'
                      : 'These temporary instances are lost too, with the data inside them:'
                  }}
                </p>
                <app-held-instances-list [held]="held" />
              </div>
            }
          } @else if (instancesUnread()) {
            <p class="text-fl-warning" data-testid="cluster-instances-unread">
              Its temporary instances could not be read. Any that run here are lost too, with their
              data.
            </p>
          }
          @if (ownServers()) {
            <div class="text-fl-body-sm">
              <button
                type="button"
                class="fl-link"
                [attr.aria-expanded]="byHandOpen()"
                aria-controls="give-back-by-hand"
                data-testid="give-back-by-hand-toggle"
                (click)="toggleByHand()"
              >
                {{ byHandOpen() ? 'Hide' : 'Give a server back by hand' }}
              </button>
            </div>
            @if (byHandOpen()) {
              <div id="give-back-by-hand" class="fl-stack text-fl-body-sm">
                <span>
                  For a server Flui cannot reach. Run this on it as root, or as a user with sudo.
                </span>
                @if (command(); as line) {
                  <pre
                    class="fl-mono m-0 max-h-32 overflow-auto whitespace-pre-wrap break-all rounded-fl-md border border-fl-border bg-fl-surface-subtle p-3"
                    data-testid="give-back-command"
                    >{{ line }}</pre>
                  <div>
                    <button flButton size="sm" type="button" (click)="copy(line)">
                      <fl-icon [name]="copied() ? 'lucideCheck' : 'lucideCopy'" [size]="14" />
                      {{ copied() ? 'Copied' : 'Copy command' }}
                    </button>
                  </div>
                } @else if (commandError()) {
                  <span class="text-fl-danger">{{ commandError() }}</span>
                } @else {
                  <fl-spinner label="Loading the command" />
                }
              </div>
            }
          }
        </div>
        <footer class="fl-dialog__footer">
          <button flButton="ghost" type="button" [disabled]="deleting()" (click)="cancelled.emit()">
            Cancel
          </button>
          @if (failed()) {
            <button
              flButton
              type="button"
              data-testid="remove-anyway"
              [disabled]="deleting()"
              (click)="confirmed.emit({ removeAnyway: true })"
            >
              Remove from Flui anyway
            </button>
          }
          <button
            flButton="danger"
            type="button"
            data-testid="confirm-delete"
            [disabled]="deleting()"
            (click)="confirmed.emit({ removeAnyway: false })"
          >
            @if (deleting()) {
              <fl-spinner label="Deleting" />
              Deleting…
            } @else {
              {{ failed() ? 'Try again' : 'Delete cluster' }}
            }
          </button>
        </footer>
      </div>
    </div>
  `,
})
export class ClusterDeleteDialog implements OnInit {
  private readonly sshAccess = inject(SshAccessService);
  private readonly ownServer = inject(OwnServerClusterService);
  private readonly clipboard = inject(Clipboard);
  private readonly copies = inject(CopiesService);

  readonly name = input.required<string>();
  readonly clusterId = input<string | null>(null);
  readonly ownServers = input(false);
  readonly deleting = input(false);
  /** The last deletion stopped part way: only then can it be removed from Flui anyway. */
  readonly failed = input(false);
  readonly reason = input<string | undefined>();
  readonly cancelled = output<void>();
  readonly confirmed = output<{ removeAnyway: boolean }>();

  private readonly access = signal<SshAccessView | null>(null);
  protected readonly locked = computed(() => lockedOnceGivenBack(this.access()));
  protected readonly instances = signal<readonly HeldInstance[] | null>(null);
  protected readonly instancesUnread = signal(false);
  protected readonly applications = signal<LostApplicationsDto | null>(null);
  protected readonly applicationsUnread = signal(false);
  protected readonly appsOpen = signal(false);
  protected readonly byHandOpen = signal(false);
  protected readonly command = signal<string | null>(null);
  protected readonly commandError = signal<string | null>(null);
  protected readonly copied = signal(false);

  ngOnInit(): void {
    const id = this.clusterId();
    if (!id) return;
    this.copies.onCluster(id).then(
      (taken) => {
        this.instances.set(taken.instances);
        this.applications.set(taken.applications);
        this.applicationsUnread.set(!taken.applications);
      },
      () => {
        this.instancesUnread.set(true);
        this.applicationsUnread.set(true);
      },
    );
    if (!this.ownServers()) return;
    firstValueFrom(this.sshAccess.get(id)).then(
      (view) => this.access.set(view),
      () => this.access.set(null),
    );
  }

  protected lost(apps: LostApplicationsDto): string {
    const all =
      apps.total === 1
        ? '1 application is lost with it'
        : `${apps.total} applications are lost with it`;
    if (!apps.withoutBackup) return `${all}.`;
    const without = apps.withoutBackup === 1 ? '1 keeps data' : `${apps.withoutBackup} keep data`;
    return `${all}. ${without} with no backup.`;
  }

  protected backupOf(app: LostApplicationDto): string {
    if (app.lastBackupAt) {
      const day = new Date(app.lastBackupAt).toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
      });
      return `Backed up ${day}`;
    }
    return app.holdsData ? 'No backup' : 'No data';
  }

  protected toggleByHand(): void {
    this.byHandOpen.set(!this.byHandOpen());
    if (!this.byHandOpen() || this.command()) return;
    this.commandError.set(null);
    this.ownServer.uninstallCommand().then(
      (c) => this.command.set(c.command),
      () => this.commandError.set('The command could not be loaded. Try again in a moment.'),
    );
  }

  protected copy(text: string): void {
    if (!this.clipboard.copy(text)) return;
    this.copied.set(true);
    setTimeout(() => this.copied.set(false), 1500);
  }
}
