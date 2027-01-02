import {
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { firstValueFrom } from 'rxjs';
import {
  ObjectStorageKeyFormDto,
  ObjectStorageKeyStatusDto,
  UpdateKeyDestinationsResultDto,
} from '../../../core/api';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlErrorState, FlLoadingState } from '../../../ui/patterns/states';
import { FlTable } from '../../../ui/patterns/table';
import { FlButton } from '../../../ui/primitives/button';
import { FlStatus, StatusTone } from '../../../ui/primitives/status';
import { ProviderUseKeysService, UseKeyValues } from '../../service/provider-use-keys.service';
import { untilAccepted } from './provider-storage-key-wait';
import { ProviderUseKeyForm } from './provider-use-key-form';
import { ProviderUseKeyGuide } from './provider-use-key-guide';
import {
  HELD_KEY,
  countOf,
  databaseSentence,
  hasNoSuchKey,
  storageKeyFields,
  useKeyErrorText,
  wordsForAPerson,
} from './provider-use-keys';

const INTRO: Record<string, string> = {
  hetzner: 'Object Storage credentials, made in the project that holds your backups.',
  scaleway: 'A key that only reaches Object Storage, in the project that holds your backups.',
};

/** The key backups use at a provider, and the destinations that still hold an older one. */
@Component({
  selector: 'app-provider-storage-key-panel',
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
      <fl-panel title="Key for backups" data-testid="storage-key">
        @if (canChange() && !asking() && status()) {
          <button
            panelActions
            flButton
            size="sm"
            type="button"
            data-testid="storage-key-connect"
            [disabled]="updating()"
            (click)="ask()"
          >
            {{ status()?.connected ? 'Replace key' : 'Connect a key' }}
          </button>
        }
        @if (status(); as s) {
          <div class="fl-stack">
            <fl-status [tone]="inUse().tone" [label]="inUse().label" />
            @if (s.source === 'account' && said()) {
              <p class="text-fl-body-sm text-fl-ink-muted">{{ said() }}</p>
            }
            @if (outdated(); as many) {
              <fl-alert
                tone="warning"
                [title]="
                  many === 1
                    ? '1 backup destination still holds an older key'
                    : many + ' backup destinations still hold an older key'
                "
                data-testid="storage-key-outdated"
              >
                Do not revoke the old key at the provider until this is done.
                @if (canChange()) {
                  <button
                    alertActions
                    flButton
                    size="sm"
                    type="button"
                    data-testid="storage-key-update"
                    [disabled]="updating() || saving()"
                    (click)="update()"
                  >
                    {{ updating() ? 'Updating…' : 'Update destinations' }}
                  </button>
                }
              </fl-alert>
            }
            @if (updateError()) {
              <fl-alert tone="error" title="The destinations were not updated">{{
                updateError()
              }}</fl-alert>
            }
            @if (result(); as r) {
              <p class="text-fl-body-sm" role="status" data-testid="storage-key-updated">
                {{ updatedSentence() }}
              </p>
              @if (r.refused.length) {
                <fl-alert tone="error" title="Some destinations keep the old key">
                  @for (d of r.refused; track d.id) {
                    <span class="block">{{ d.name }}: {{ d.reason }}</span>
                  }
                </fl-alert>
              }
            }
            @if (s.counts.databases) {
              <fl-alert
                tone="warning"
                title="Do not revoke the old key yet"
                data-testid="storage-key-databases"
              >
                @if (s.databases?.length) {
                  These databases still hold it.
                  @for (line of databases(); track line) {
                    <span class="block">{{ line }}</span>
                  }
                } @else {
                  {{ databaseCount() }} it until their next successful backup, and a paused one
                  until its backups are resumed.
                }
              </fl-alert>
            }
            @if (s.destinations?.length) {
              <div class="fl-table-wrap">
                <table flTable density="dense">
                  <thead>
                    <tr>
                      <th scope="col">Backup destination</th>
                      <th scope="col">Bucket</th>
                      <th scope="col">Key</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (d of s.destinations; track d.id) {
                      @let held = heldKey[d.key];
                      <tr>
                        <td>{{ d.name }}</td>
                        <td class="fl-mono">{{ d.bucket }}</td>
                        <td>
                          <fl-status
                            [tone]="d.key === 'account' && s.connected ? 'warning' : held.tone"
                            [label]="held.label"
                          />
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            }
            @if (askError()) {
              <fl-alert tone="error" title="The key could not be asked for">{{
                askError()
              }}</fl-alert>
            }
            @if (asking() && form() && !form()?.guide) {
              <app-provider-use-key-form
                use="storage"
                [intro]="intro()"
                [fields]="fields()"
                [saving]="saving()"
                [error]="saveError()"
                (submitted)="connect($event)"
                (cancelled)="cancel()"
              />
            }
          </div>
        } @else if (failed()) {
          <fl-error-state
            title="The key for backups could not be read"
            (retry)="load(provider())"
          />
        } @else {
          <fl-loading-state [rows]="2" />
        }
      </fl-panel>
      @if (guided(); as asked) {
        <app-provider-use-key-guide
          use="storage"
          [asked]="asked"
          [providerName]="providerName()"
          [saving]="saving()"
          [waiting]="waiting()"
          [error]="saveError()"
          (submitted)="connect($event)"
          (cancelled)="cancel()"
        />
      }
    }
  `,
})
export class ProviderStorageKeyPanel {
  private readonly keys = inject(ProviderUseKeysService);

  readonly provider = input.required<string>();
  readonly providerName = input.required<string>();
  readonly canChange = input(false);
  /** Changes when the account key does: destinations that hold it are then out of date. */
  readonly accountKeyVersion = input(0);

  protected readonly status = signal<ObjectStorageKeyStatusDto | null>(null);
  protected readonly result = signal<UpdateKeyDestinationsResultDto | null>(null);
  protected readonly absent = signal(false);
  protected readonly failed = signal(false);
  protected readonly asking = signal(false);
  protected readonly saving = signal(false);
  /** The provider does not know the key yet, and Flui is asking again. */
  protected readonly waiting = signal(false);
  protected readonly updating = signal(false);
  protected readonly saveError = signal('');
  protected readonly updateError = signal('');
  protected readonly heldKey = HELD_KEY;

  protected readonly form = signal<ObjectStorageKeyFormDto | null>(null);
  protected readonly askError = signal('');
  protected readonly fields = computed(() => {
    const form = this.form();
    return form ? storageKeyFields(form) : [];
  });
  protected readonly guided = computed(() => {
    const form = this.form();
    return this.asking() && form?.guide ? form : null;
  });
  protected readonly intro = computed(
    () => INTRO[this.provider()] ?? 'A key that only reaches the storage of your backups.',
  );
  protected readonly said = computed(() => wordsForAPerson(this.status()?.warning));
  protected readonly databases = computed(() =>
    (this.status()?.databases ?? []).map(databaseSentence),
  );
  protected readonly databaseCount = computed(() => {
    const many = this.status()?.counts.databases ?? 0;
    return `${countOf(many, 'database')} ${many === 1 ? 'holds' : 'hold'}`;
  });
  protected readonly outdated = computed(() => {
    const s = this.status();
    if (!s?.source) return 0;
    return s.connected ? s.counts.account + s.counts.previous : s.counts.previous;
  });
  protected readonly inUse = computed<{ tone: StatusTone; label: string }>(() => {
    const source = this.status()?.source;
    if (source === 'storage') return { tone: 'success', label: `Uses its own key${this.place()}` };
    if (source === 'account') return { tone: 'neutral', label: 'Uses the account key' };
    return { tone: 'neutral', label: 'No key connected' };
  });
  private readonly place = computed(() => {
    const region = this.status()?.region;
    return region ? `, in ${region}` : '';
  });
  protected readonly updatedSentence = computed(() => {
    const many = this.result()?.updated.length ?? 0;
    return many ? `${countOf(many, 'destination')} updated.` : 'No destination was updated.';
  });

  /** The key being connected: an earlier one, cancelled while it waited, is not sent again. */
  private attempt = 0;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.attempt++);
    effect(() => {
      const provider = this.provider();
      this.accountKeyVersion();
      untracked(() => void this.load(provider));
    });
  }

  protected async load(provider: string): Promise<void> {
    this.failed.set(false);
    try {
      this.status.set(await firstValueFrom(this.keys.storage(provider)));
      this.absent.set(false);
    } catch (error) {
      this.status.set(null);
      this.absent.set(hasNoSuchKey(error));
      this.failed.set(true);
    }
  }

  protected async ask(): Promise<void> {
    this.saveError.set('');
    this.askError.set('');
    try {
      this.form.set(await firstValueFrom(this.keys.storageForm(this.provider())));
      this.asking.set(true);
    } catch (error) {
      this.askError.set(useKeyErrorText(error));
    }
  }

  protected async connect(values: UseKeyValues): Promise<void> {
    if (this.saving()) return;
    const attempt = ++this.attempt;
    const provider = this.provider();
    this.saving.set(true);
    this.saveError.set('');
    try {
      const status = await untilAccepted(
        () => firstValueFrom(this.keys.connectStorage(provider, values)),
        {
          seconds: this.form()?.settlesInSeconds ?? 0,
          waiting: () => this.waiting.set(true),
          stopped: () => attempt !== this.attempt,
        },
      );
      if (!status) return;
      if (attempt !== this.attempt) {
        await this.load(this.provider());
        return;
      }
      this.status.set(status);
      this.result.set(null);
      this.asking.set(false);
    } catch (error) {
      if (attempt === this.attempt) this.saveError.set(useKeyErrorText(error));
    } finally {
      if (attempt === this.attempt) this.settle();
    }
  }

  protected cancel(): void {
    this.attempt++;
    this.asking.set(false);
    this.settle();
  }

  private settle(): void {
    this.saving.set(false);
    this.waiting.set(false);
  }

  protected async update(): Promise<void> {
    if (this.updating()) return;
    this.updating.set(true);
    this.updateError.set('');
    this.result.set(null);
    try {
      this.result.set(await firstValueFrom(this.keys.updateDestinations(this.provider())));
      await this.load(this.provider());
    } catch (error) {
      this.updateError.set(useKeyErrorText(error));
    } finally {
      this.updating.set(false);
    }
  }
}
