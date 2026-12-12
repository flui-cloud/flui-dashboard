import {
  Component,
  inject,
  signal,
  computed,
  effect,
  OnDestroy,
  NgZone,
  untracked,
} from '@angular/core';
import { provideIcons } from '@ng-icons/core';
import {
  lucideX,
  lucideMinus,
  lucideTerminal,
  lucideMonitor,
  lucideChevronRight,
  lucideMaximize2,
  lucideMinimize2,
  lucideChevronLeft,
} from '@ng-icons/lucide';
import { HttpErrorResponse } from '@angular/common/http';
import { QuickSshService, WaysInRequest } from '../../service/quick-ssh.service';
import { SshTerminalComponent } from '../compute/ssh-terminal.component';
import { MaskModeService } from '../../../core/services/mask-mode.service';
import { ClusterService } from '../../service/cluster.service';
import { SshAccessNode, SshAccessService, SshAccessView } from '../../service/ssh-access.service';
import { TerminalAvailabilityService } from '../../service/terminal-availability.service';
import { ServerWaysInComponent } from './server-ways-in.component';
import { FlEmptyState, FlLoadingState } from '../../../ui/patterns/states';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlButton } from '../../../ui/primitives/button';
import { FlIcon } from '../../../ui/primitives/icon';
import { FlSpinner } from '../../../ui/primitives/spinner';
import { FlStatus } from '../../../ui/primitives/status';

interface ChosenCluster {
  id: string;
  name: string;
}

function messageOf(error: unknown): string {
  if (error instanceof HttpErrorResponse) {
    const message = (error.error as { message?: string | string[] } | null)?.message;
    if (Array.isArray(message)) return message.join(' ');
    if (message) return message;
  }
  return 'Flui could not read the servers of this cluster.';
}

type ResizeEdge = 'top' | 'left' | 'top-left' | null;

const MIN_W = 360;
const MIN_H = 280;

@Component({
  selector: 'app-quick-ssh-overlay',
  imports: [
    SshTerminalComponent,
    ServerWaysInComponent,
    FlEmptyState,
    FlLoadingState,
    FlAlert,
    FlButton,
    FlIcon,
    FlSpinner,
    FlStatus,
  ],
  providers: [
    provideIcons({
      lucideX,
      lucideMinus,
      lucideTerminal,
      lucideMonitor,
      lucideChevronRight,
      lucideMaximize2,
      lucideMinimize2,
      lucideChevronLeft,
    }),
  ],
  host: { class: 'contents' },
  template: `
    @if (sshService.isOpen()) {
      <section
        class="fl-panel fixed bottom-4 right-4 z-50 flex select-none flex-col overflow-hidden"
        aria-label="SSH access"
        [style.width.px]="width()"
        [style.height.px]="height()"
        [class.cursor-nw-resize]="activeEdge() === 'top-left'"
        [class.cursor-n-resize]="activeEdge() === 'top'"
        [class.cursor-w-resize]="activeEdge() === 'left'"
      >
        <div
          class="group absolute left-3 right-3 top-0 z-10 h-1.5 cursor-n-resize"
          (mousedown)="startResize($event, 'top')"
        >
          <div
            class="absolute inset-x-0 top-0.5 h-0.5 bg-fl-border opacity-0 transition-opacity group-hover:opacity-100"
          ></div>
        </div>

        <div
          class="group absolute bottom-3 left-0 top-3 z-10 w-1.5 cursor-w-resize"
          (mousedown)="startResize($event, 'left')"
        >
          <div
            class="absolute inset-y-0 left-0.5 w-0.5 bg-fl-border opacity-0 transition-opacity group-hover:opacity-100"
          ></div>
        </div>

        <div
          class="absolute left-0 top-0 z-20 h-4 w-4 cursor-nw-resize"
          (mousedown)="startResize($event, 'top-left')"
        ></div>

        <header class="fl-panel__header shrink-0 flex-nowrap">
          <div class="flex min-w-0 flex-1 items-center gap-2">
            <fl-icon name="lucideTerminal" [size]="16" class="text-fl-ink-muted" />
            @if (sshService.activeSession(); as session) {
              <h2 class="fl-panel__title truncate">{{ session.serverName }}</h2>
              @if (session.clusterName) {
                <span class="hidden truncate text-fl-body-sm text-fl-ink-muted sm:block">
                  {{ session.clusterName }}
                </span>
              }
              <fl-status tone="success" label="Connected" />
            } @else {
              <h2 class="fl-panel__title">Get into a server</h2>
            }
          </div>

          <div class="fl-panel__actions">
            @if (sshService.activeSession()) {
              <button flButton="ghost" size="sm" type="button" (click)="changeNode()">
                Change
              </button>
            }
            <button
              flButton="ghost"
              size="sm"
              [iconOnly]="true"
              type="button"
              [attr.aria-label]="isExpanded() ? 'Compact' : 'Expand'"
              [title]="isExpanded() ? 'Compact' : 'Expand'"
              (click)="toggleSize()"
            >
              <fl-icon [name]="isExpanded() ? 'lucideMinimize2' : 'lucideMaximize2'" />
            </button>
            <button
              flButton="ghost"
              size="sm"
              [iconOnly]="true"
              type="button"
              aria-label="Minimize"
              title="Minimize"
              (click)="sshService.minimize()"
            >
              <fl-icon name="lucideMinus" />
            </button>
            <button
              flButton="ghost"
              size="sm"
              [iconOnly]="true"
              type="button"
              aria-label="Close"
              title="Close"
              (click)="close()"
            >
              <fl-icon name="lucideX" />
            </button>
          </div>
        </header>

        @if (!sshService.activeSession()) {
          <div class="flex-1 overflow-y-auto px-4 py-3 select-text" data-testid="ssh-guide">
            @if (server(); as node) {
              @if (chosen(); as c) {
                <div class="mb-3 flex items-center gap-2">
                  <button flButton="ghost" size="sm" type="button" (click)="back()">
                    <fl-icon name="lucideChevronLeft" [size]="14" />
                    {{ singleServer() ? 'Clusters' : c.name }}
                  </button>
                  <span class="fl-mono truncate text-fl-body-sm">{{ node.name }}</span>
                </div>
                <app-server-ways-in
                  [clusterId]="c.id"
                  [clusterName]="c.name"
                  [ownServers]="!!view()?.ownServers"
                  [node]="node"
                  [browserTerminal]="browserTerminal()"
                  (openInBrowser)="openInBrowser(c, node)"
                />
              }
            } @else if (chosen(); as c) {
              <div class="mb-3 flex items-center gap-2">
                <button flButton="ghost" size="sm" type="button" (click)="back()">
                  <fl-icon name="lucideChevronLeft" [size]="14" />
                  Clusters
                </button>
                <span class="truncate text-fl-body-sm font-medium">{{ c.name }}</span>
              </div>
              @if (viewLoading()) {
                <div class="fl-row text-fl-body-sm">
                  <fl-spinner label="Reading the servers" /> Reading the servers…
                </div>
              } @else if (viewError()) {
                <fl-alert tone="error" title="Could not read the servers">{{
                  viewError()
                }}</fl-alert>
              } @else if (view(); as v) {
                <ul class="m-0 list-none divide-y divide-fl-border-subtle p-0">
                  @for (node of v.nodes; track node.name) {
                    <li>
                      <button
                        type="button"
                        class="group flex w-full items-center gap-3 px-1 py-2 text-left hover:bg-fl-surface-hover"
                        (click)="server.set(node)"
                      >
                        <span class="flex min-w-0 flex-1 flex-col">
                          <span class="fl-mono truncate text-fl-body-sm text-fl-ink">{{
                            node.name
                          }}</span>
                          @if (node.address) {
                            <span class="fl-mono text-fl-caption text-fl-ink-muted">{{
                              node.address
                            }}</span>
                          }
                        </span>
                        <fl-icon name="lucideChevronRight" [size]="14" class="text-fl-ink-muted" />
                      </button>
                    </li>
                  } @empty {
                    <li class="py-2 text-fl-body-sm text-fl-ink-muted">
                      This cluster has no servers.
                    </li>
                  }
                </ul>
              }
            } @else {
              <p class="mb-2 text-fl-body-sm text-fl-ink-muted">
                @if (browserTerminal()) {
                  Choose a server: open a shell here, or get the commands for your computer.
                } @else {
                  Shells open from your own computer. Choose a server for the commands.
                }
              </p>
              @if (clustersLoading()) {
                <fl-loading-state [rows]="3" />
              } @else if (clusterRows().length === 0) {
                <fl-empty-state icon="lucideMonitor" title="No clusters yet" [compact]="true" />
              } @else {
                <ul class="m-0 list-none divide-y divide-fl-border-subtle p-0">
                  @for (c of clusterRows(); track c.id) {
                    <li>
                      <button
                        type="button"
                        class="group flex w-full items-center gap-3 px-1 py-2 text-left hover:bg-fl-surface-hover"
                        (click)="choose(c)"
                      >
                        <span
                          class="min-w-0 flex-1 truncate text-fl-body-sm font-medium text-fl-ink"
                        >
                          {{ c.name }}
                        </span>
                        <fl-icon name="lucideChevronRight" [size]="14" class="text-fl-ink-muted" />
                      </button>
                    </li>
                  }
                </ul>
              }
            }
          </div>
        }
        @if (sshService.activeSession(); as session) {
          <div class="flex-1 overflow-hidden">
            <app-ssh-terminal [serverId]="session.serverId" [serverIp]="session.serverIp" />
          </div>
        }
      </section>
    }
  `,
})
export class QuickSshOverlayComponent implements OnDestroy {
  protected readonly sshService = inject(QuickSshService);
  private readonly clusterService = inject(ClusterService);
  private readonly access = inject(SshAccessService);
  private readonly availability = inject(TerminalAvailabilityService);
  private readonly zone = inject(NgZone);
  private readonly maskMode = inject(MaskModeService);

  protected readonly browserTerminal = this.availability.browserTerminal;
  protected readonly clustersLoading = signal(false);
  protected readonly chosen = signal<ChosenCluster | null>(null);
  protected readonly view = signal<SshAccessView | null>(null);
  protected readonly viewLoading = signal(false);
  protected readonly viewError = signal<string | null>(null);
  protected readonly server = signal<SshAccessNode | null>(null);
  protected readonly singleServer = computed(() => this.view()?.nodes.length === 1);
  protected readonly clusterRows = computed<ChosenCluster[]>(() =>
    this.clusterService.clusters().filter((c): c is typeof c & ChosenCluster => !!c.id && !!c.name),
  );

  protected readonly width = signal(780);
  protected readonly height = signal(460);
  protected readonly activeEdge = signal<ResizeEdge>(null);
  protected readonly isExpanded = signal(false);

  private resizeStartX = 0;
  private resizeStartY = 0;
  private resizeStartW = 0;
  private resizeStartH = 0;
  private edge: ResizeEdge = null;
  private wantedServer: string | undefined;
  private loaded = false;

  private readonly onMouseMove = (e: MouseEvent) => this.doResize(e);
  private readonly onMouseUp = () => this.stopResize();

  /**
   * Addresses come back masked or not by mask mode, so a server list left open
   * across a toggle is read again. Skips its own first run.
   */
  constructor() {
    let first = true;
    effect(() => {
      this.maskMode.enabled();
      if (first) {
        first = false;
        return;
      }
      const c = this.chosen();
      if (c) this.readServers(c);
    });
    effect(() => {
      if (!this.sshService.isOpen()) return;
      untracked(() => {
        this.availability.load();
        if (!this.loaded) this.loadClusters();
      });
    });
    effect(() => {
      if (!this.sshService.isOpen() || !this.sshService.request()) return;
      const request = this.sshService.takeRequest();
      if (request) untracked(() => this.answer(request));
    });
  }

  loadClusters(): void {
    this.loaded = true;
    this.clustersLoading.set(true);
    this.clusterService
      .loadClusters()
      .catch(() => undefined)
      .finally(() => this.clustersLoading.set(false));
  }

  choose(c: ChosenCluster): void {
    this.wantedServer = undefined;
    this.readServers(c);
  }

  back(): void {
    if (this.server() && !this.singleServer()) {
      this.server.set(null);
      return;
    }
    this.server.set(null);
    this.chosen.set(null);
    this.view.set(null);
  }

  openInBrowser(c: ChosenCluster, node: SshAccessNode): void {
    this.sshService.setSession({
      serverId: node.nodeId,
      serverIp: node.address ?? '',
      serverName: node.name,
      clusterId: c.id,
      clusterName: c.name,
    });
  }

  private answer(request: WaysInRequest): void {
    this.wantedServer = request.serverName;
    this.readServers({ id: request.clusterId, name: request.clusterName });
  }

  private readServers(c: ChosenCluster): void {
    this.chosen.set(c);
    this.server.set(null);
    this.view.set(null);
    this.viewError.set(null);
    this.viewLoading.set(true);
    this.access.get(c.id).subscribe({
      next: (v) => {
        this.view.set(v);
        this.viewLoading.set(false);
        const wanted = v.nodes.find((n) => n.name === this.wantedServer);
        this.wantedServer = undefined;
        if (wanted) this.server.set(wanted);
        else if (v.nodes.length === 1) this.server.set(v.nodes[0]);
      },
      error: (error: unknown) => {
        this.viewError.set(messageOf(error));
        this.viewLoading.set(false);
      },
    });
  }

  ngOnDestroy(): void {
    this.removeListeners();
  }

  startResize(event: MouseEvent, edge: ResizeEdge): void {
    event.preventDefault();
    this.edge = edge;
    this.activeEdge.set(edge);
    this.resizeStartX = event.clientX;
    this.resizeStartY = event.clientY;
    this.resizeStartW = this.width();
    this.resizeStartH = this.height();

    this.zone.runOutsideAngular(() => {
      document.addEventListener('mousemove', this.onMouseMove);
      document.addEventListener('mouseup', this.onMouseUp);
    });
  }

  private doResize(event: MouseEvent): void {
    const dx = this.resizeStartX - event.clientX;
    const dy = this.resizeStartY - event.clientY;

    const maxW = window.innerWidth - 32;
    const maxH = window.innerHeight - 32;

    let newW = this.resizeStartW;
    let newH = this.resizeStartH;

    if (this.edge === 'left' || this.edge === 'top-left') {
      newW = Math.min(maxW, Math.max(MIN_W, this.resizeStartW + dx));
    }
    if (this.edge === 'top' || this.edge === 'top-left') {
      newH = Math.min(maxH, Math.max(MIN_H, this.resizeStartH + dy));
    }

    this.zone.run(() => {
      this.width.set(newW);
      this.height.set(newH);
    });
  }

  private stopResize(): void {
    this.edge = null;
    this.zone.run(() => this.activeEdge.set(null));
    this.removeListeners();
  }

  private removeListeners(): void {
    document.removeEventListener('mousemove', this.onMouseMove);
    document.removeEventListener('mouseup', this.onMouseUp);
  }

  toggleSize(): void {
    const expanded = !this.isExpanded();
    this.isExpanded.set(expanded);
    this.width.set(expanded ? 1000 : 780);
    this.height.set(expanded ? 600 : 460);
  }

  changeNode(): void {
    this.sshService.clearSession();
  }

  close(): void {
    this.sshService.close();
  }
}
