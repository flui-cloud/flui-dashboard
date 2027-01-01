import { DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { PermissionService } from '../../../../core/services/permission.service';
import { FlActionsMenu, MenuAction } from '../../../../ui/overlays/actions-menu';
import { ConfirmService } from '../../../../ui/overlays/confirm';
import { FlAlert } from '../../../../ui/patterns/alert';
import { FlPanel } from '../../../../ui/patterns/panel';
import { FlTable } from '../../../../ui/patterns/table';
import { KeptDestination } from '../../../model/destination-forget.models';
import { DestinationForgetService } from '../../../service/destination-forget.service';

/** Storage taken off Flui, ready to come back with its backups. */
@Component({
  selector: 'app-kept-destinations',
  imports: [DatePipe, FlActionsMenu, FlAlert, FlPanel, FlTable],
  template: `
    @if (forgetting.kept().length) {
      <fl-panel title="Removed from Flui" [flush]="true" data-testid="kept-destinations">
        <p class="px-4 py-3 text-fl-body-sm text-fl-ink-muted">
          Connect one again and its backups come back.
        </p>
        @if (failed(); as message) {
          <fl-alert tone="error" title="Not deleted">{{ message }}</fl-alert>
        }
        <div class="fl-table-wrap">
          <table flTable density="dense">
            <thead>
              <tr>
                <th scope="col">Name</th>
                <th scope="col">Bucket</th>
                <th scope="col" class="is-num">Backups</th>
                <th scope="col">Removed</th>
                <th scope="col" class="is-fit"><span class="fl-sr">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              @for (k of forgetting.kept(); track k.id) {
                <tr>
                  <td class="fl-cell-name">{{ k.name }}</td>
                  <td>
                    <span class="fl-mono fl-cell-clip" [title]="place(k)">{{ place(k) }}</span>
                  </td>
                  <td class="is-num">{{ k.backups }}</td>
                  <td>{{ k.keptAt | date: 'd MMM y' }}</td>
                  <td class="is-fit">
                    <fl-actions-menu
                      [compact]="true"
                      [label]="'Actions for ' + k.name"
                      [items]="actions()"
                      (action)="onAction(k, $event)"
                    />
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </fl-panel>
    }
  `,
})
export class KeptDestinationsComponent implements OnInit {
  protected readonly forgetting = inject(DestinationForgetService);
  private readonly confirm = inject(ConfirmService);
  private readonly permissions = inject(PermissionService);
  private readonly router = inject(Router);

  protected readonly failed = signal<string | null>(null);

  ngOnInit(): void {
    void this.forgetting.loadKept();
  }

  protected place(k: KeptDestination): string {
    return k.pathPrefix ? `${k.bucket}/${k.pathPrefix}` : k.bucket;
  }

  protected actions(): readonly MenuAction[] {
    return [
      { id: 'connect', label: 'Connect again', disabled: !this.permissions.can('cluster:manage') },
      {
        id: 'delete',
        label: 'Delete for good',
        danger: true,
        separatorBefore: true,
        disabled: !this.permissions.can('cluster:destroy'),
      },
    ];
  }

  protected onAction(k: KeptDestination, action: string): void {
    if (action === 'connect') {
      void this.router.navigate(['/management/backup/destinations/new'], {
        queryParams: { kept: k.id },
      });
    } else if (action === 'delete') void this.delete(k);
  }

  private async delete(k: KeptDestination): Promise<void> {
    const sure = await this.confirm.confirm({
      title: `Delete ${k.name} for good?`,
      body: 'The files stay, but their password is deleted and nobody can open them again.',
      confirmLabel: 'Delete for good',
      destructive: true,
      typeToConfirm: k.name,
    });
    if (!sure) return;
    this.failed.set(null);
    try {
      await this.forgetting.deleteKept(k.id);
    } catch (err) {
      this.failed.set(
        (err as { error?: { message?: string } })?.error?.message ?? 'Try again in a moment.',
      );
    }
  }
}
