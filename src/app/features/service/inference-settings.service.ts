import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, tap, catchError, throwError } from 'rxjs';
import { InferenceService } from '../../core/api/api/inference.service';
import { AssistantService } from '../../core/api/api/assistant.service';
import { InferenceConnectionDto } from '../../core/api/model/inferenceConnectionDto';
import { ConnectModelOfferDto } from '../../core/api/model/connectModelOfferDto';
import { ModelOfferDto } from '../../core/api/model/modelOfferDto';
import { InferenceProviderInfoDto } from '../../core/api/model/inferenceProviderInfoDto';
import { CreateInferenceConnectionDto } from '../../core/api/model/createInferenceConnectionDto';
import { ValidationResultDto } from '../../core/api/model/validationResultDto';
import { AssistantRecommendationsDto } from '../../core/api/model/assistantRecommendationsDto';
import { RecommendationGroupDto } from '../../core/api/model/recommendationGroupDto';
import { RecommendedModelDto } from '../../core/api/model/recommendedModelDto';
import { AppConfigService } from '../../core/services/app-config.service';

export type UsageKind = 'visitor' | 'guest' | 'person' | 'platform';

export interface InferenceUsageByKind {
  kind: UsageKind;
  people: number;
  calls: number;
  tokens: number;
}

export interface InferenceUsage {
  since: string | null;
  byKind: InferenceUsageByKind[];
}

type InferenceProvider = 'contabo' | 'hetzner' | 'scaleway';

type ModelOpts = { model?: string; provider?: string; connectionId?: string } | null | undefined;

@Injectable({ providedIn: 'root' })
export class InferenceSettingsService {
  private readonly api = inject(InferenceService);
  private readonly assistantApi = inject(AssistantService);
  private readonly http = inject(HttpClient);
  private readonly appConfig = inject(AppConfigService);

  readonly providers = signal<InferenceProviderInfoDto[]>([]);
  readonly configuredProviders = computed(() => this.providers().filter((p) => p.configured));
  readonly connections = signal<InferenceConnectionDto[]>([]);
  /** Models the providers host, which nobody uses until their key is connected. */
  readonly offers = signal<ModelOfferDto[]>([]);
  readonly recommendations = signal<AssistantRecommendationsDto | null>(null);
  readonly isHosted = signal(false);

  loadRecommendations(): void {
    this.assistantApi.assistantControllerGetRecommendations().subscribe({
      next: (r) => this.recommendations.set(r),
      error: () => this.recommendations.set(null),
    });
  }

  groupFor(opts: ModelOpts): RecommendationGroupDto | undefined {
    const rec = this.recommendations();
    if (!rec || !opts) return undefined;
    if (opts.provider) return rec.groups.find((g) => g.matchProvider === opts.provider);
    if (opts.connectionId) {
      const conn = this.connections().find((c) => c.id === opts.connectionId);
      if (!conn) return undefined;
      return rec.groups.find(
        (g) => !!g.matchConnectionHost && !!conn.baseUrl?.includes(g.matchConnectionHost),
      );
    }
    return undefined;
  }

  recommendedModelFor(opts: ModelOpts): RecommendedModelDto | undefined {
    if (!opts?.model) return undefined;
    return this.groupFor(opts)?.models.find((m) => m.model === opts.model);
  }

  /** Says whether the answer arrived: without one the list is empty, not known to be. */
  loadProviders(): Promise<boolean> {
    return arrived(this.api.inferenceControllerListProviders(), (p) => this.providers.set(p ?? []));
  }

  loadConnections(): Promise<boolean> {
    return arrived(this.api.inferenceControllerListConnections(), (c) =>
      this.connections.set(c ?? []),
    );
  }

  loadOffers(): Promise<boolean> {
    return arrived(this.http.get<ModelOfferDto[]>(this.offersUrl()), (o) =>
      this.offers.set(o ?? []),
    );
  }

  connectOffer(provider: string, dto: ConnectModelOfferDto): Observable<InferenceConnectionDto> {
    return this.http
      .post<InferenceConnectionDto>(
        `${this.offersUrl()}/${encodeURIComponent(provider)}/connect`,
        dto,
      )
      .pipe(tap(() => this.loadConnections()));
  }

  validateProvider(provider: InferenceProvider): Observable<ValidationResultDto> {
    return this.api.inferenceControllerValidateProvider(provider);
  }

  createConnection(dto: CreateInferenceConnectionDto): Observable<InferenceConnectionDto> {
    return this.api.inferenceControllerCreateConnection(dto).pipe(
      tap(() => this.loadConnections()),
      catchError((err) => {
        if (err?.status === 403) this.isHosted.set(true);
        return throwError(() => err);
      }),
    );
  }

  validateConnection(id: string): Observable<ValidationResultDto> {
    return this.api.inferenceControllerValidateConnection(id);
  }

  deleteConnection(id: string): Observable<void> {
    return this.api.inferenceControllerDeleteConnection(id).pipe(tap(() => this.loadConnections()));
  }

  usage(days: number): Observable<InferenceUsage> {
    return this.http.get<InferenceUsage>(`${this.appConfig.apiBaseUrl}/api/v1/inference/usage`, {
      params: { days },
    });
  }

  private offersUrl(): string {
    return `${this.appConfig.apiBaseUrl}/api/v1/inference/offers`;
  }
}

function arrived<T>(call: Observable<T>, put: (value: T | null) => void): Promise<boolean> {
  return new Promise((done) =>
    call.subscribe({
      next: (value) => {
        put(value);
        done(true);
      },
      error: () => {
        put(null);
        done(false);
      },
    }),
  );
}
