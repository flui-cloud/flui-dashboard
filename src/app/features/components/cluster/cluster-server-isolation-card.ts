import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, input, output, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { CanDirective } from '../../../core/directives/can.directive';
import { ToastService } from '../../../shared/services/toast.service';
import { ConfirmService } from '../../../ui/overlays/confirm';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlTable } from '../../../ui/patterns/table';
import { FlButton } from '../../../ui/primitives/button';
import { FlStatus, StatusTone } from '../../../ui/primitives/status';
import {
  NodeMaintenanceRow,
  NodeMaintenanceService,
  NodeMaintenanceView,
} from '../../service/node-maintenance.service';

interface Said {
  readonly tone: StatusTone;
  readonly label: string;
}

const OPEN =
  'Applications on the same server can reach each other over local IPv6 addresses, whatever their network rules say. This includes guest areas and temporary instances.';

const ON_SERVER: Record<string, Said> = {
  on: { tone: 'success', label: 'Kept apart' },
  off: { tone: 'warning', label: 'Not kept apart' },
  no_tool: { tone: 'warning', label: 'Not possible on this server' },
  pods_have_ipv6: { tone: 'warning', label: 'Not possible: applications here use IPv6' },
};

/** Whether applications that share a server are kept from each other, as every server reports it. */
@Component({
  selector: 'app-cluster-server-isolation-card',
  imports: [CanDirective, FlButton, FlPanel, FlStatus, FlTable],
  host: { class: 'block' },
  template: `
    <fl-panel title="Applications on the same server" [flush]="true" data-testid="server-isolation">
      <div panelActions class="fl-row">
        <fl-status [tone]="state().tone" [label]="state().label" />
        <button
          *fluiCan="'cluster:manage'"
          flButton="ghost"
          size="sm"
          type="button"
          [disabled]="saving()"
          (click)="toggle()"
        >
          {{ on() ? 'Turn off' : 'Turn on' }}
        </button>
      </div>
      <p class="px-4 pt-3 text-sm text-fl-ink-muted">{{ sentence() }}</p>
      <div class="fl-table-wrap">
        <table flTable density="dense">
          <thead>
            <tr>
              <th scope="col">Server</th>
              <th scope="col">Applications</th>
            </tr>
          </thead>
          <tbody>
            @for (server of view().nodes; track server.name) {
              @let said = onServer(server);
              <tr>
                <td class="fl-mono">{{ server.name }}</td>
                <td><fl-status [tone]="said.tone" [label]="said.label" /></td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    </fl-panel>
  `,
})
export class ClusterServerIsolationCard {
  private readonly maintenance = inject(NodeMaintenanceService);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);

  readonly clusterId = input.required<string>();
  readonly view = input.required<NodeMaintenanceView>();
  readonly changed = output<NodeMaintenanceView>();

  protected readonly saving = signal(false);
  protected readonly on = computed(() => this.view().serverIsolation?.choice === 'on');

  protected readonly state = computed<Said>(() => {
    const isolation = this.view().serverIsolation;
    if (isolation?.confirmed) return { tone: 'success', label: 'Kept apart' };
    if (isolation?.choice === 'on') return { tone: 'warning', label: 'Not confirmed everywhere' };
    if (isolation?.choice === 'off') return { tone: 'warning', label: 'Off' };
    return { tone: 'warning', label: 'Not decided' };
  });

  protected readonly sentence = computed(() => {
    const isolation = this.view().serverIsolation;
    if (isolation?.confirmed) {
      return 'Applications on the same server cannot reach each other over local IPv6 addresses. Every server confirms it.';
    }
    if (isolation?.choice !== 'on') return OPEN;
    const never = this.view().nodes.some((n) =>
      ['no_tool', 'pods_have_ipv6'].includes(n.serverIsolation ?? ''),
    );
    return never
      ? 'It is on, but not every server can do it: see below.'
      : 'It is on. Servers report within a few minutes.';
  });

  protected onServer(server: NodeMaintenanceRow): Said {
    return (
      ON_SERVER[server.serverIsolation ?? ''] ?? { tone: 'neutral', label: 'Not reported yet' }
    );
  }

  protected async toggle(): Promise<void> {
    const enabled = !this.on();
    const agreed = await this.confirm.confirm(
      enabled
        ? {
            title: 'Keep applications on the same server apart?',
            body: 'They stop reaching each other over local IPv6 addresses. IPv4 traffic stays as it is, and nothing restarts.',
            confirmLabel: 'Turn on',
          }
        : {
            title: 'Let applications on the same server reach each other?',
            body: 'They can reach each other again over local IPv6 addresses, whatever their network rules say. This includes guest areas and temporary instances.',
            confirmLabel: 'Turn off',
            destructive: true,
          },
    );
    if (!agreed) return;
    this.saving.set(true);
    try {
      this.changed.emit(
        await firstValueFrom(this.maintenance.setServerIsolation(this.clusterId(), enabled)),
      );
    } catch (error) {
      const said = error instanceof HttpErrorResponse ? error.error?.message : null;
      this.toast.showError({
        title: 'Nothing changed',
        message: typeof said === 'string' ? said : 'The change could not be saved. Try again.',
      });
    } finally {
      this.saving.set(false);
    }
  }
}
