import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Observable } from 'rxjs';
import { InfrastructureClustersService } from '../../../core/api/api/infrastructureClusters.service';
import { PermissionService } from '../../../core/services/permission.service';
import { ConfirmService } from '../../../ui/overlays/confirm';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlField } from '../../../ui/patterns/field';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlLoadingState } from '../../../ui/patterns/states';
import { FlButton } from '../../../ui/primitives/button';
import { FlStatus } from '../../../ui/primitives/status';
import {
  SandboxSettings,
  SandboxSettingsService,
  SettingSource,
} from '../../service/sandbox-settings.service';

export function sourceLabel(source: SettingSource): string {
  return source === 'set' ? 'set here' : 'from the environment';
}

@Component({
  selector: 'app-demo-settings',
  imports: [ReactiveFormsModule, FlAlert, FlField, FlPanel, FlLoadingState, FlButton, FlStatus],
  host: { class: 'fl-stack' },
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    @if (error()) {
      <fl-alert tone="error" title="Demo">{{ error() }}</fl-alert>
    }
    @if (settings(); as s) {
      <fl-panel title="Demo" data-testid="demo-settings">
        @if (canOperate()) {
          <button
            panelActions
            flButton
            size="sm"
            type="button"
            data-testid="demo-pause-toggle"
            (click)="toggle(s)"
            [disabled]="busy()"
          >
            {{ s.acceptingClaims ? 'Pause' : 'Resume' }}
          </button>
        }
        <dl class="m-0 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-fl-body-sm">
          <dt class="text-fl-ink-muted">New areas</dt>
          <dd class="m-0 flex items-center gap-2">
            <fl-status
              [tone]="s.acceptingClaims ? 'success' : 'warning'"
              [label]="s.acceptingClaims ? 'Open' : 'Paused'"
            />
            <span class="text-fl-caption text-fl-ink-muted">{{
              source(s.acceptingClaimsSource)
            }}</span>
          </dd>
          <dt class="text-fl-ink-muted">Areas</dt>
          <dd class="m-0" data-testid="demo-slots">
            At most {{ s.maxSlots }}, {{ s.claimedAreas }} held now
            <span class="text-fl-caption text-fl-ink-muted">· {{ source(s.maxSlotsSource) }}</span>
            @if (s.slotsInMemory !== undefined && s.slotsInMemory !== null) {
              <span
                class="block text-fl-caption text-fl-ink-muted"
                data-testid="demo-slots-in-memory"
              >
                The memory in use has room for {{ s.slotsInMemory
                }}{{ s.slotsInMemory < s.maxSlots ? ', so new guests stop there' : '' }}.
              </span>
            }
          </dd>
          <dt class="text-fl-ink-muted">Cluster</dt>
          <dd class="m-0" data-testid="demo-cluster">
            {{ s.clusterName ?? s.clusterId ?? 'None' }}
            <span class="text-fl-caption text-fl-ink-muted">· {{ source(s.clusterSource) }}</span>
            @if (s.clusterId && s.clusterStatus !== undefined && s.clusterStatus !== 'ready') {
              <span class="block text-fl-body-sm text-fl-danger" data-testid="demo-cluster-gone">
                {{
                  s.clusterStatus === null || s.clusterStatus === 'deleted'
                    ? 'This cluster no longer exists'
                    : 'This cluster is ' + s.clusterStatus
                }}: no guest can get an area until it is ready or another is chosen.
              </span>
            }
          </dd>
        </dl>
        @if (!s.acceptingClaims) {
          <p class="m-0 mt-3 text-fl-body-sm text-fl-ink-muted">
            Guests can look around; only people you invited can start deploying. Those already in
            keep their areas.
          </p>
        }

        @if (canOperate()) {
          <form
            class="mt-4 flex flex-wrap items-end gap-2"
            [formGroup]="slotsForm"
            (ngSubmit)="saveSlots()"
          >
            <fl-field label="Areas at most" for="demo-max-slots" class="w-40">
              <div class="fl-input fl-input--lg">
                <input
                  id="demo-max-slots"
                  type="number"
                  min="0"
                  formControlName="maxSlots"
                  data-testid="demo-slots-input"
                />
              </div>
            </fl-field>
            <button flButton size="sm" type="submit" [disabled]="busy() || slotsForm.invalid">
              Save
            </button>
          </form>
        }
        @if (canMoveCluster() && clusters().length > 0) {
          <form
            class="mt-3 flex flex-wrap items-end gap-2"
            [formGroup]="clusterForm"
            (ngSubmit)="moveCluster(s)"
          >
            <fl-field label="Cluster for new areas" for="demo-cluster" class="w-64">
              <span class="fl-select-wrap">
                <select
                  id="demo-cluster"
                  class="fl-select"
                  formControlName="clusterId"
                  data-testid="demo-cluster-select"
                >
                  @for (c of clusters(); track c.id) {
                    <option [value]="c.id">{{ c.name }}</option>
                  }
                </select>
              </span>
            </fl-field>
            <button
              flButton
              size="sm"
              type="submit"
              [disabled]="busy() || clusterForm.value.clusterId === s.clusterId"
            >
              Move
            </button>
          </form>
        }
      </fl-panel>
    } @else if (!error()) {
      <fl-loading-state label="Reading the demo settings" />
    }
  `,
})
export class DemoSettingsComponent implements OnInit {
  private readonly service = inject(SandboxSettingsService);
  private readonly clustersApi = inject(InfrastructureClustersService);
  private readonly perms = inject(PermissionService);
  private readonly confirmService = inject(ConfirmService);
  private readonly fb = inject(FormBuilder);

  readonly settings = signal<SandboxSettings | null>(null);
  readonly clusters = signal<Array<{ id: string; name: string }>>([]);
  readonly error = signal<string | null>(null);
  readonly busy = signal(false);

  readonly canOperate = computed(() => this.perms.can('sandbox:operate'));
  readonly canMoveCluster = computed(() => this.perms.can('cluster:manage'));

  readonly slotsForm = this.fb.nonNullable.group({
    maxSlots: [0, [Validators.required, Validators.min(0)]],
  });
  readonly clusterForm = this.fb.nonNullable.group({ clusterId: [''] });

  protected readonly source = sourceLabel;

  ngOnInit(): void {
    this.load();
    if (this.canMoveCluster()) {
      this.clustersApi.clustersControllerListClusters().subscribe({
        next: (list) =>
          this.clusters.set(
            (list ?? [])
              .filter((c) => c.status === 'ready' && c.clusterType === 'workload')
              .map((c) => ({ id: c.id, name: c.name })),
          ),
        error: () => this.clusters.set([]),
      });
    }
  }

  toggle(s: SandboxSettings): void {
    this.run(
      this.service.update({ acceptingClaims: !s.acceptingClaims }),
      'The demo could not be changed.',
    );
  }

  saveSlots(): void {
    if (this.slotsForm.invalid) return;
    const { maxSlots } = this.slotsForm.getRawValue();
    this.run(
      this.service.update({ maxSlots: Math.floor(maxSlots) }),
      'The number of areas could not be saved.',
    );
  }

  async moveCluster(s: SandboxSettings): Promise<void> {
    const { clusterId } = this.clusterForm.getRawValue();
    if (!clusterId || clusterId === s.clusterId) return;
    const name = this.clusters().find((c) => c.id === clusterId)?.name ?? clusterId;
    const ok = await this.confirmService.confirm({
      title: 'Move new guest areas',
      body:
        `New areas will be built on ${name}. Areas waiting on the current cluster are rebuilt there.` +
        (s.claimedAreas > 0
          ? ` ${s.claimedAreas} area(s) guests hold stay where they are until they end.`
          : ''),
      confirmLabel: 'Move',
    });
    if (!ok) return;
    this.run(
      this.service.setCluster(clusterId, s.claimedAreas > 0),
      'The cluster could not be changed.',
    );
  }

  private run(call: Observable<SandboxSettings>, failure: string): void {
    this.busy.set(true);
    this.error.set(null);
    call.subscribe({
      next: (s) => {
        this.busy.set(false);
        this.apply(s);
      },
      error: (err) => {
        this.busy.set(false);
        this.error.set(err?.error?.message ?? failure);
      },
    });
  }

  private apply(s: SandboxSettings): void {
    this.settings.set(s);
    this.slotsForm.reset({ maxSlots: s.maxSlots });
    this.clusterForm.reset({ clusterId: s.clusterId ?? '' });
  }

  private load(): void {
    this.service.get().subscribe({
      next: (s) => this.apply(s),
      error: (err) => this.error.set(err?.error?.message ?? 'The demo settings could not be read.'),
    });
  }
}
