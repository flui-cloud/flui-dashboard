import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { AppConfigService } from '../../core/services/app-config.service';
import { AccessRequestRecord } from '../model/iam.model';
import { IamService } from './iam.service';

/** Requests to reach data: listed, answered, or taken back by whoever asked. */
@Injectable({ providedIn: 'root' })
export class AccessRequestsService {
  private readonly http = inject(HttpClient);
  private readonly appConfig = inject(AppConfigService);
  private readonly iam = inject(IamService);

  private readonly _requests = signal<AccessRequestRecord[]>([]);
  readonly requests = this._requests.asReadonly();
  readonly pending = computed(() => this._requests().filter((r) => r.status === 'pending'));

  private get base(): string {
    return `${this.appConfig.apiBaseUrl}/api/v1/iam/access-requests`;
  }

  load(): void {
    this.http.get<AccessRequestRecord[]>(this.base).subscribe({
      next: (rows) => this._requests.set(rows),
      error: () => this._requests.set([]),
    });
  }

  /** Approving writes a temporary grant, so the grants are read again. */
  decide(id: string, decision: 'approve' | 'reject'): void {
    this.http.post<AccessRequestRecord>(`${this.base}/${id}/${decision}`, {}).subscribe({
      next: (row) => {
        this.replace(row);
        if (decision === 'approve') this.iam.loadGrants();
      },
      error: (e) => this.iam.fail(`${decision} access request`, e),
    });
  }

  /** Whoever asked takes the request back before anybody answers. */
  withdraw(id: string): void {
    this.http.post<AccessRequestRecord>(`${this.base}/${id}/withdraw`, {}).subscribe({
      next: (row) => this.replace(row),
      error: (e) => this.iam.fail('withdraw access request', e),
    });
  }

  private replace(row: AccessRequestRecord): void {
    this._requests.update((all) => all.map((r) => (r.id === row.id ? row : r)));
  }
}
