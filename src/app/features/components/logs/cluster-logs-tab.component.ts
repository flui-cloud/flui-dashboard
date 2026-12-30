import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { map } from 'rxjs';
import { spanFrom } from '../../model/log.models';
import { LogBook } from '../../service/log-book';
import { ServerMeasures } from '../../service/server-measures';
import { LogViewerComponent } from './log-viewer.component';
import { ServerLanesComponent } from './server-lanes.component';

/** What was written on one cluster; with one server picked, next to what the server was doing. */
@Component({
  selector: 'app-cluster-logs-tab',
  imports: [LogViewerComponent, ServerLanesComponent],
  providers: [LogBook, ServerMeasures],
  template: `
    <app-log-viewer [named]="server() ? 'part' : 'source'" [file]="'cluster-logs'">
      @if (servers().length) {
        <span logPick class="fl-select-wrap">
          <select
            class="fl-select"
            aria-label="Of what"
            (change)="look($any($event.target).value)"
            data-testid="log-server"
          >
            <option value="" [selected]="!server()">Whole cluster</option>
            @for (one of servers(); track one.id) {
              <option [value]="one.id" [selected]="server() === one.id">{{ one.name }}</option>
            }
          </select>
        </span>
      }
      @if (server() && measures.lanes().length) {
        <app-server-lanes logLanes [lanes]="measures.lanes()" />
      }
    </app-log-viewer>
  `,
})
export class ClusterLogsTabComponent {
  private readonly book = inject(LogBook);
  protected readonly measures = inject(ServerMeasures);
  private readonly route = inject(ActivatedRoute);
  private readonly cluster = toSignal(
    this.route.parent!.paramMap.pipe(map((p) => p.get('id') ?? '')),
    { requireSync: true },
  );
  protected readonly servers = computed(() =>
    this.book.sources().filter((source) => source.kind === 'server'),
  );
  protected readonly server = signal('');

  constructor() {
    effect(() => {
      const clusterId = this.cluster();
      const asked = this.route.snapshot.queryParamMap;
      untracked(() => {
        this.server.set(asked.get('server') ?? '');
        this.book.open(this.scopeOf(clusterId), { span: spanFrom(asked) });
      });
    });
    effect(() => {
      const [server, over] = [this.server(), this.book.overview()];
      const name = this.servers().find((s) => s.id === server)?.name;
      untracked(() => {
        if (!server || !over) this.measures.clear();
        else void this.measures.load(this.cluster(), [server, name ?? ''], over);
      });
    });
  }

  protected look(server: string): void {
    this.server.set(server);
    this.book.about(this.scopeOf(this.cluster()));
  }

  private scopeOf(clusterId: string) {
    const server = this.server();
    return server ? { clusterId, servers: [server] } : { clusterId };
  }
}
