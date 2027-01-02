import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { DnsKeyChangeDto, DnsKeyClusterDto, DnsKeyFormDto } from '../../../core/api';
import { ConfirmService } from '../../../ui/overlays/confirm';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlErrorState, FlLoadingState } from '../../../ui/patterns/states';
import { FlTable } from '../../../ui/patterns/table';
import { FlButton } from '../../../ui/primitives/button';
import { FlStatus, StatusTone } from '../../../ui/primitives/status';
import { ProviderUseKeysService, UseKeyValues } from '../../service/provider-use-keys.service';
import { ProviderUseKeyForm } from './provider-use-key-form';
import { ProviderUseKeyGuide } from './provider-use-key-guide';
import { hasNoSuchKey, useKeyErrorText, wordsForAPerson } from './provider-use-keys';

const INTRO: Record<string, string> = {
  hetzner:
    'An API token with read and write access, made in the project that holds your DNS zones. A token reaches one whole project, so keep the zones in a project of their own.',
  scaleway:
    'A key with the DomainsDNSFullAccess permission on the project that holds your DNS zones.',
};
const ANY_INTRO = 'A key that only changes the records of your domains.';

const ON_CLUSTER: Record<DnsKeyClusterDto['state'], { tone: StatusTone; label: string }> = {
  updated: { tone: 'success', label: 'Uses the new key' },
  not_used: { tone: 'neutral', label: 'Keeps no copy' },
  failed: { tone: 'warning', label: 'Still holds the old key' },
};

/** The key DNS records and certificates use at a provider. */
@Component({
  selector: 'app-provider-dns-key-panel',
  imports: [
    FlAlert,
    FlButton,
    FlErrorState,
    FlLoadingState,
    FlPanel,
    FlStatus,
    FlTable,
    ProviderUseKeyForm,
    ProviderUseKeyGuide,
  ],
  host: {
    class: 'fl-stack',
    '[hidden]': 'absent()',
    '[class.col-span-full]': '!!guided()',
  },
  template: `
    @if (!absent()) {
      <fl-panel
        [title]="status()?.beta ? 'Key for DNS (beta)' : 'Key for DNS'"
        data-testid="dns-key"
      >
        @if (canChange() && !asking() && status()) {
          <div panelActions class="fl-row">
            @if (status()?.connected) {
              <button
                flButton="ghost"
                size="sm"
                type="button"
                data-testid="dns-key-remove"
                [disabled]="removing()"
                (click)="remove()"
              >
                {{ removing() ? 'Removing…' : 'Remove' }}
              </button>
            }
            <button
              flButton
              size="sm"
              type="button"
              data-testid="dns-key-connect"
              [disabled]="removing()"
              (click)="ask()"
            >
              {{ status()?.connected ? 'Replace key' : 'Connect a key' }}
            </button>
          </div>
        }
        @if (status(); as s) {
          <div class="fl-stack">
            <fl-status [tone]="inUse().tone" [label]="inUse().label" />
            @if (said(); as text) {
              @if (needsAttention()) {
                <fl-alert tone="warning" title="Needs attention">{{ text }}</fl-alert>
              } @else {
                <p class="text-fl-body-sm text-fl-ink-muted">{{ text }}</p>
              }
            }
            @if (s.note) {
              <p class="text-fl-body-sm text-fl-ink-muted" role="status">{{ s.note }}</p>
            }
            @if (s.clusters?.length) {
              <div class="fl-table-wrap">
                <table flTable density="dense">
                  <thead>
                    <tr>
                      <th scope="col">Cluster</th>
                      <th scope="col">Key</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (cluster of s.clusters; track cluster.id) {
                      @let on = onCluster[cluster.state];
                      <tr>
                        <td>{{ cluster.name }}</td>
                        <td>
                          <fl-status [tone]="on.tone" [label]="on.label" />
                          @if (cluster.error) {
                            <span class="block text-fl-body-sm text-fl-ink-muted">{{
                              cluster.error
                            }}</span>
                          }
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            }
            @if (removeError()) {
              <fl-alert tone="error" title="The key was not removed">{{ removeError() }}</fl-alert>
            }
            @if (askError()) {
              <fl-alert tone="error" title="The key could not be asked for">{{
                askError()
              }}</fl-alert>
            }
            @if (asking() && form() && !form()?.guide) {
              <app-provider-use-key-form
                use="dns"
                [intro]="intro()"
                [fields]="fields()"
                [saving]="saving()"
                [error]="saveError()"
                (submitted)="connect($event)"
                (cancelled)="asking.set(false)"
              />
            }
          </div>
        } @else if (failed()) {
          <fl-error-state title="The DNS key could not be read" (retry)="load(provider())" />
        } @else {
          <fl-loading-state [rows]="2" />
        }
      </fl-panel>
      @if (guided(); as asked) {
        <app-provider-use-key-guide
          use="dns"
          [asked]="asked"
          [providerName]="providerName()"
          [saving]="saving()"
          [error]="saveError()"
          (submitted)="connect($event)"
          (cancelled)="asking.set(false)"
        />
      }
    }
  `,
})
export class ProviderDnsKeyPanel {
  private readonly keys = inject(ProviderUseKeysService);
  private readonly confirm = inject(ConfirmService);

  readonly provider = input.required<string>();
  readonly providerName = input.required<string>();
  readonly canChange = input(false);
  /** Changes when the account key does: the copies in use may have followed it. */
  readonly accountKeyVersion = input(0);

  protected readonly status = signal<DnsKeyChangeDto | null>(null);
  protected readonly absent = signal(false);
  protected readonly failed = signal(false);
  protected readonly asking = signal(false);
  protected readonly saving = signal(false);
  protected readonly removing = signal(false);
  protected readonly saveError = signal('');
  protected readonly removeError = signal('');
  protected readonly onCluster = ON_CLUSTER;

  protected readonly form = signal<DnsKeyFormDto | null>(null);
  protected readonly askError = signal('');
  protected readonly fields = computed(() => this.form()?.fields ?? []);
  protected readonly guided = computed(() => {
    const form = this.form();
    return this.asking() && form?.guide ? form : null;
  });
  protected readonly intro = computed(() => INTRO[this.provider()] ?? ANY_INTRO);
  protected readonly said = computed(() => wordsForAPerson(this.status()?.warning));
  protected readonly needsAttention = computed(() => {
    const s = this.status();
    return !!s && (s.connected || s.staleClusters > 0);
  });
  protected readonly inUse = computed<{ tone: StatusTone; label: string }>(() => {
    const source = this.status()?.source;
    if (source === 'dns') return { tone: 'success', label: 'Uses its own key' };
    if (source === 'account') return { tone: 'neutral', label: 'Uses the account key' };
    if (this.status()?.required) return { tone: 'neutral', label: 'Needs a key of its own' };
    return { tone: 'neutral', label: 'No key connected' };
  });

  constructor() {
    effect(() => {
      const provider = this.provider();
      this.accountKeyVersion();
      untracked(() => void this.load(provider));
    });
  }

  protected async load(provider: string): Promise<void> {
    this.failed.set(false);
    try {
      this.status.set(await firstValueFrom(this.keys.dns(provider)));
      this.absent.set(false);
    } catch (error) {
      this.status.set(null);
      this.absent.set(hasNoSuchKey(error));
      this.failed.set(true);
    }
  }

  protected async ask(): Promise<void> {
    this.saveError.set('');
    this.removeError.set('');
    this.askError.set('');
    try {
      this.form.set(await firstValueFrom(this.keys.dnsForm(this.provider())));
      this.asking.set(true);
    } catch (error) {
      this.askError.set(useKeyErrorText(error));
    }
  }

  protected async connect(values: UseKeyValues): Promise<void> {
    if (this.saving()) return;
    this.saving.set(true);
    this.saveError.set('');
    try {
      this.status.set(await firstValueFrom(this.keys.connectDns(this.provider(), values)));
      this.asking.set(false);
    } catch (error) {
      this.saveError.set(useKeyErrorText(error));
    } finally {
      this.saving.set(false);
    }
  }

  protected async remove(): Promise<void> {
    const agreed = await this.confirm.confirm({
      title: 'Remove the key for DNS?',
      body: this.status()?.required
        ? 'Flui will no longer reach the domains kept there until another key is connected.'
        : 'DNS records and certificates go back to the key of the whole account, and a copy of it is kept on every cluster that serves your zones.',
      confirmLabel: 'Remove key',
      destructive: true,
    });
    if (!agreed || this.removing()) return;
    this.removing.set(true);
    this.removeError.set('');
    try {
      this.status.set(await firstValueFrom(this.keys.removeDns(this.provider())));
    } catch (error) {
      this.removeError.set(useKeyErrorText(error));
    } finally {
      this.removing.set(false);
    }
  }
}
