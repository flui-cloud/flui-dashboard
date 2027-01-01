import { Dialog } from '@angular/cdk/dialog';
import { DatePipe } from '@angular/common';
import { Component, DestroyRef, computed, effect, inject, input, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { CanDirective } from '../../../core/directives/can.directive';
import { MaskModeService } from '../../../core/services/mask-mode.service';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlTable } from '../../../ui/patterns/table';
import { FlButton } from '../../../ui/primitives/button';
import { FlStatus, StatusTone } from '../../../ui/primitives/status';
import {
  NameServerAnswer,
  NameServersService,
  NameServersView,
  ServerNames,
  changeUnderWay,
} from '../../service/name-servers.service';
import { NameServersDialog, NameServersDialogData } from './name-servers-dialog';

const LOOK_EVERY_MS = 3_000;

interface Said {
  readonly tone: StatusTone;
  readonly label: string;
}

/** Who a cluster asks when it looks up a name, and whether each server gets an answer. */
@Component({
  selector: 'app-cluster-name-servers-card',
  imports: [CanDirective, DatePipe, FlAlert, FlButton, FlPanel, FlStatus, FlTable],
  host: { class: 'block' },
  template: `
    @if (view(); as v) {
      <fl-panel title="Name servers" [flush]="true" data-testid="name-servers-card">
        <div panelActions class="fl-row">
          <fl-status [tone]="state().tone" [label]="state().label" />
          <button
            *fluiCan="'cluster:manage'"
            flButton="ghost"
            size="sm"
            type="button"
            data-testid="name-servers-change"
            [disabled]="!v.canChange || masked()"
            [attr.title]="v.whyNot"
            (click)="change(v)"
          >
            Change
          </button>
        </div>
        <div class="flex flex-col gap-3 px-4 py-3">
          <p class="m-0 text-sm text-fl-ink-muted">
            Who this cluster asks when it looks up a name:
            @for (one of v.nameServers; track one.address; let last = $last) {
              <span class="whitespace-nowrap text-fl-ink"
                >{{ one.name }} <span class="fl-mono">{{ one.address }}</span>{{
                  last ? '.' : ', '
                }}</span
              >
            } @empty {
              <span class="text-fl-ink">{{ v.says }}.</span>
            }
          </p>
          @if (v.change; as last) {
            @if (changing()) {
              <div data-testid="name-servers-progress">
                <p class="m-0 mb-1.5 text-sm" aria-live="polite">{{ last.says }}</p>
                <span
                  class="fl-bar"
                  role="progressbar"
                  aria-label="Changing the name servers"
                  aria-valuemin="0"
                  aria-valuemax="100"
                  [attr.aria-valuenow]="last.progress"
                  ><span [style.width.%]="last.progress"></span
                ></span>
              </div>
            } @else if (last.status === 'FAILED') {
              <fl-alert tone="error" title="The last change did not go through">
                {{ last.says }}
                @for (note of last.notes; track note) {
                  <span class="block">{{ note }}</span>
                }
              </fl-alert>
            }
          }
          @if (v.warning && !changing()) {
            <fl-alert tone="warning" title="New certificates may take longer">{{
              v.warning
            }}</fl-alert>
          }
        </div>
        <div class="fl-table-wrap">
          <table flTable density="dense">
            <thead>
              <tr>
                <th scope="col">Server</th>
                <th scope="col">Answers</th>
              </tr>
            </thead>
            <tbody>
              @for (server of v.servers; track server.server) {
                <tr>
                  <td class="fl-mono">{{ server.server }}</td>
                  <td>
                    <div class="flex flex-wrap gap-x-4 gap-y-1">
                      @for (said of onServer(server); track said.label) {
                        <fl-status [tone]="said.tone" [label]="said.label" />
                      }
                    </div>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        @if (v.change?.status === 'COMPLETED' && v.change; as last) {
          <p class="m-0 px-4 pb-3 pt-2 text-xs text-fl-ink-muted" data-testid="name-servers-last">
            Last changed{{ last.by ? ' by ' + last.by : '' }}
            @if (last.endedAt) {
              on {{ last.endedAt | date: 'medium' }}
            }
          </p>
        }
      </fl-panel>
    }
  `,
})
export class ClusterNameServersCard {
  private readonly names = inject(NameServersService);
  private readonly dialog = inject(Dialog);
  protected readonly masked = inject(MaskModeService).enabled;

  readonly clusterId = input.required<string>();
  readonly provider = input<string | null>(null);

  protected readonly view = signal<NameServersView | null>(null);
  protected readonly changing = computed(() => changeUnderWay(this.view()));
  private timer: ReturnType<typeof setTimeout> | undefined;

  protected readonly state = computed<Said>(() => {
    const servers = this.view()?.servers ?? [];
    if (this.changing()) return { tone: 'progress', label: 'Changing' };
    if (servers.some((one) => one.nameServers.some((each) => !each.answers))) {
      return { tone: 'warning', label: 'Some do not answer' };
    }
    if (servers.some((one) => one.follows === false)) {
      return { tone: 'warning', label: 'Not the same everywhere' };
    }
    return servers.length && servers.every((one) => one.reported)
      ? { tone: 'success', label: 'All answer' }
      : { tone: 'neutral', label: 'Not reported yet' };
  });

  constructor() {
    effect(() => {
      const id = this.clusterId();
      clearTimeout(this.timer);
      void this.load(id);
    });
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
  }

  protected onServer(server: ServerNames): Said[] {
    if (!server.reported) return [{ tone: 'neutral', label: 'Not reported yet' }];
    const said = server.nameServers.map(answer);
    if (!said.length) return [{ tone: 'warning', label: 'None found' }];
    return server.follows === false
      ? [...said, { tone: 'warning', label: 'Not what the cluster is set to' }]
      : said;
  }

  protected async change(view: NameServersView): Promise<void> {
    const data: NameServersDialogData = {
      clusterId: this.clusterId(),
      provider: this.provider(),
      now: view.choice,
    };
    const started = await firstValueFrom(
      this.dialog.open<NameServersView>(NameServersDialog, {
        data,
        backdropClass: 'fl-backdrop',
        ariaModal: true,
        autoFocus: 'dialog',
      }).closed,
    );
    if (started) this.show(this.clusterId(), started);
  }

  private async load(id: string): Promise<void> {
    try {
      const view = await firstValueFrom(this.names.get(id));
      if (id === this.clusterId()) this.show(id, view);
    } catch {
      if (id !== this.clusterId()) return;
      if (this.changing()) this.lookAgain(id);
      else this.view.set(null);
    }
  }

  private show(id: string, view: NameServersView): void {
    this.view.set(view);
    if (this.changing()) this.lookAgain(id);
  }

  private lookAgain(id: string): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.load(id), LOOK_EVERY_MS);
  }
}

const answer = (one: NameServerAnswer): Said =>
  one.answers
    ? { tone: 'success', label: one.address }
    : { tone: 'error', label: `${one.address} does not answer` };
