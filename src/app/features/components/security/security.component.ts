import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { provideIcons } from '@ng-icons/core';
import { lucideRefreshCw } from '@ng-icons/lucide';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlMetric, FlMetricStrip } from '../../../ui/patterns/metric-strip';
import { FlPageHeader } from '../../../ui/patterns/page-header';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlEmptyState, FlLoadingState } from '../../../ui/patterns/states';
import { FlTable } from '../../../ui/patterns/table';
import { FlButton } from '../../../ui/primitives/button';
import { FlIcon } from '../../../ui/primitives/icon';
import { FlStatus } from '../../../ui/primitives/status';
import { FlTag } from '../../../ui/primitives/tag';
import { AgentConcession, ConcessionOperation } from '../../model/agent-cycle.models';
import { NewAddress, PermanentGrant } from '../../model/security-overview.models';
import { AgentCycleService } from '../../service/agent-cycle.service';
import { SecurityOverviewService } from '../../service/security-overview.service';
import { AgentRevokeDialogComponent } from '../agents/agent-revoke-dialog.component';
import {
  STATE_LABEL,
  STATE_TONE,
  errorMessage,
  exposureRows,
  findingsLabel,
  findingsTone,
  fixLabel,
  nodeRow,
  nodesToReboot,
  whereLabel,
} from './security-view';

@Component({
  selector: 'app-security',
  imports: [
    AgentRevokeDialogComponent,
    DatePipe,
    RouterLink,
    FlAlert,
    FlButton,
    FlEmptyState,
    FlIcon,
    FlLoadingState,
    FlMetric,
    FlMetricStrip,
    FlPageHeader,
    FlPanel,
    FlStatus,
    FlTable,
    FlTag,
  ],
  providers: [provideIcons({ lucideRefreshCw })],
  templateUrl: './security.component.html',
})
export class SecurityComponent implements OnInit {
  protected readonly service = inject(SecurityOverviewService);
  private readonly cycle = inject(AgentCycleService);
  protected readonly label = STATE_LABEL;
  protected readonly tone = STATE_TONE;
  protected readonly fixLabel = fixLabel;
  protected readonly findingsLabel = findingsLabel;
  protected readonly findingsTone = findingsTone;
  protected readonly whereLabel = whereLabel;

  protected readonly data = this.service.overview;
  protected readonly showWaiting = signal(false);
  protected readonly rows = computed(() => {
    const o = this.data();
    return o ? exposureRows(o) : { shown: [], waiting: [] };
  });
  protected readonly nodes = computed(() => (this.data()?.nodeHygiene?.items ?? []).map(nodeRow));
  protected readonly toReboot = computed(() => {
    const o = this.data();
    return o ? nodesToReboot(o) : 0;
  });

  protected readonly revokeTarget = signal<AgentConcession | null>(null);
  protected readonly running = signal<ConcessionOperation[]>([]);
  protected readonly loadingRunning = signal(false);
  protected readonly revoking = signal<string | null>(null);
  protected readonly revokeError = signal<string | null>(null);
  protected readonly marking = signal<string | null>(null);
  protected readonly markError = signal<string | null>(null);

  ngOnInit(): void {
    void this.service.load();
  }

  protected refresh(): void {
    void this.service.load();
  }

  protected checkNow(): void {
    void this.service.check();
  }

  protected async markKnown(address: NewAddress): Promise<void> {
    this.marking.set(address.id);
    this.markError.set(null);
    try {
      await this.service.markKnown(address.id);
    } catch (err) {
      this.markError.set(errorMessage(err, `${address.address} could not be marked as known.`));
    } finally {
      this.marking.set(null);
    }
  }

  protected openRevoke(grant: PermanentGrant): void {
    this.revokeTarget.set({
      id: grant.id,
      action: grant.action,
      sentence: grant.sentence,
      createdAt: grant.since,
      lastUsedAt: grant.lastUsedAt,
    });
    this.running.set([]);
    this.revokeError.set(null);
    this.loadingRunning.set(true);
    this.cycle.runningUnder(grant.id).subscribe({
      next: (ops) => {
        this.running.set(ops);
        this.loadingRunning.set(false);
      },
      error: (err: unknown) => {
        this.loadingRunning.set(false);
        this.revokeError.set(
          errorMessage(err, 'What is still running under this permission could not be read.'),
        );
      },
    });
  }

  protected closeRevoke(): void {
    this.revokeTarget.set(null);
    this.running.set([]);
    this.revokeError.set(null);
  }

  protected confirmRevoke(alsoStop: boolean): void {
    const target = this.revokeTarget();
    if (!target) return;
    this.revoking.set(target.id);
    this.revokeError.set(null);
    this.cycle.revoke(target.id, alsoStop).subscribe({
      next: () => {
        this.revoking.set(null);
        this.closeRevoke();
        void this.service.load();
      },
      error: (err: unknown) => {
        this.revoking.set(null);
        this.revokeError.set(errorMessage(err, 'That permission could not be revoked.'));
      },
    });
  }
}
