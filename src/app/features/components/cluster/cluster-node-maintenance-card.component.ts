import { DatePipe, formatDate } from '@angular/common';
import { Component, LOCALE_ID, effect, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  NodeMaintenanceRow,
  NodeMaintenanceService,
  NodeMaintenanceView,
} from '../../service/node-maintenance.service';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlTable } from '../../../ui/patterns/table';
import { FlButton } from '../../../ui/primitives/button';
import { FlStatus, StatusTone } from '../../../ui/primitives/status';
import { CanDirective } from '../../../core/directives/can.directive';
import { ClusterServerIsolationCard } from './cluster-server-isolation-card';

@Component({
  selector: 'app-cluster-node-maintenance-card',
  imports: [
    FlPanel,
    FlTable,
    FlButton,
    FlStatus,
    CanDirective,
    DatePipe,
    RouterLink,
    ClusterServerIsolationCard,
  ],
  host: { class: 'fl-stack' },
  template: `
    @if (view(); as v) {
      <fl-panel title="Operating system updates" [flush]="true" data-testid="node-maintenance-card">
        <div panelActions class="fl-row">
          <fl-status
            [tone]="v.securityUpdates === 'on' ? 'success' : 'warning'"
            [label]="v.securityUpdates === 'on' ? 'Security updates on' : 'Security updates off'"
          />
          <button
            *fluiCan="'cluster:manage'"
            flButton="ghost"
            size="sm"
            type="button"
            [disabled]="saving()"
            (click)="toggle(v)"
          >
            {{ v.securityUpdates === 'on' ? 'Turn off' : 'Turn on' }}
          </button>
        </div>
        <p class="px-4 pt-3 text-sm text-fl-ink-muted">
          @if (v.nextWindow) {
            Nodes that wait for a reboot restart one at a time in the next maintenance window,
            {{ v.nextWindow | date: 'medium' }}.
          } @else {
            No maintenance window is set, so Flui never reboots these nodes.
            <a class="text-fl-accent underline" [routerLink]="['/cluster', clusterId(), 'overview']"
              >Set one in the overview</a
            >
            to let installed updates take effect.
          }
        </p>
        <div class="fl-table-wrap">
          <table flTable density="dense">
            <thead>
              <tr>
                <th scope="col">Node</th>
                <th scope="col">Updates</th>
                <th scope="col">Reboot</th>
                <th scope="col">Memory</th>
                <th scope="col">Last boot</th>
              </tr>
            </thead>
            <tbody>
              @for (n of v.nodes; track n.name) {
                <tr>
                  <td class="fl-mono">{{ n.name }}</td>
                  <td>
                    <fl-status [tone]="updatesTone(n)" [label]="updatesLabel(n)" />
                  </td>
                  <td>
                    <fl-status [tone]="rebootTone(n)" [label]="rebootLabel(n)" />
                  </td>
                  <td>
                    <fl-status [tone]="memoryTone(n)" [label]="memoryLabel(n)" />
                  </td>
                  <td class="text-fl-ink-muted">
                    {{ n.lastBoot ? (n.lastBoot | date: 'medium') : '—' }}
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </fl-panel>
      @if (v.serverIsolation) {
        <app-cluster-server-isolation-card
          [clusterId]="clusterId()!"
          [view]="v"
          (changed)="view.set($event)"
        />
      }
    }
  `,
})
export class ClusterNodeMaintenanceCardComponent {
  private readonly maintenance = inject(NodeMaintenanceService);

  readonly clusterId = input.required<string | null>();
  private readonly locale = inject(LOCALE_ID);
  readonly view = signal<NodeMaintenanceView | null>(null);
  readonly saving = signal(false);

  constructor() {
    effect(() => {
      const id = this.clusterId();
      if (!id) return;
      this.maintenance.get(id).subscribe({
        next: (v) => this.view.set(v),
        error: () => this.view.set(null),
      });
    });
  }

  toggle(v: NodeMaintenanceView): void {
    const id = this.clusterId();
    if (!id) return;
    this.saving.set(true);
    this.maintenance.setSecurityUpdates(id, v.securityUpdates !== 'on').subscribe({
      next: (next) => {
        this.view.set(next);
        this.saving.set(false);
      },
      error: () => this.saving.set(false),
    });
  }

  updatesLabel(n: NodeMaintenanceRow): string {
    if (n.securityUpdates === null) return 'Not reported yet';
    return n.securityUpdates ? 'Installed on their own' : 'Off';
  }

  updatesTone(n: NodeMaintenanceRow): StatusTone {
    if (n.securityUpdates === null) return 'neutral';
    return n.securityUpdates ? 'success' : 'warning';
  }

  rebootLabel(n: NodeMaintenanceRow): string {
    if (n.rebootRequired === null) return 'Not reported yet';
    if (!n.rebootRequired) return 'Up to date';
    if (n.marked) return n.schedulable ? 'Rebooting in this window' : 'Rebooting now';
    const since = n.waitingSince ? formatDate(n.waitingSince, 'mediumDate', this.locale) : '?';
    return `Waits since ${since} (${n.packages ?? '?'} packages)`;
  }

  rebootTone(n: NodeMaintenanceRow): StatusTone {
    if (n.rebootRequired === null) return 'neutral';
    return n.rebootRequired ? 'warning' : 'success';
  }

  memoryLabel(n: NodeMaintenanceRow): string {
    switch (n.memoryProtection) {
      case 'on':
        return 'Kept for the system';
      case 'restart':
        return 'Applied in the next window';
      case 'off':
        return 'Not kept yet';
      default:
        return 'Not reported yet';
    }
  }

  memoryTone(n: NodeMaintenanceRow): StatusTone {
    if (n.memoryProtection === 'on') return 'success';
    if (n.memoryProtection === 'restart' || n.memoryProtection === 'off') return 'warning';
    return 'neutral';
  }
}
