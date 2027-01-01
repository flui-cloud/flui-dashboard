import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ClusterService } from '../../service/cluster.service';
import { ClusterNameAvailabilityService } from '../../service/cluster-name-availability.service';
import {
  OWN_SERVER_PROVIDER,
  OwnServerClusterService,
} from '../../service/own-server-cluster.service';
import { DEFAULT_NAME_SERVERS, NameServersChoice } from '../../model/name-servers.models';
import { Crumb } from '../../../ui/patterns/breadcrumb';
import { FlAlert } from '../../../ui/patterns/alert';
import { FlField } from '../../../ui/patterns/field';
import { FlPageHeader } from '../../../ui/patterns/page-header';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlButton } from '../../../ui/primitives/button';
import { FlSpinner } from '../../../ui/primitives/spinner';
import { NameServersChoiceField } from './name-servers-choice';
import {
  clusterNameError,
  clusterNameHint,
  clusterNameValidator,
  createClusterErrorMessage,
} from './cluster-create-helpers';

@Component({
  selector: 'app-cluster-create-own-server',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    FlAlert,
    FlField,
    FlPageHeader,
    FlPanel,
    FlButton,
    FlSpinner,
    NameServersChoiceField,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="fl-page">
      <fl-page-header title="A server you already own" [breadcrumb]="breadcrumb">
        <span headerMeta>
          A server at any other provider, or a machine of yours, becomes the cluster. Flui buys
          nothing.
        </span>
      </fl-page-header>

      <fl-panel title="Server">
        <form class="fl-stack" [formGroup]="form" (ngSubmit)="create()">
          @if (createError(); as message) {
            <fl-alert
              tone="error"
              title="The cluster was not created"
              data-testid="own-server-error"
            >
              {{ message }}
            </fl-alert>
          }

          <fl-field
            label="Cluster name"
            for="own-server-name"
            [error]="nameError()"
            [hint]="nameHint()"
          >
            <div class="fl-input fl-input--lg max-w-md">
              <input
                id="own-server-name"
                type="text"
                class="fl-mono"
                placeholder="edge-1"
                formControlName="name"
              />
            </div>
          </fl-field>

          <fl-field
            label="Server address"
            for="own-server-host"
            [error]="hostError()"
            hint="Its public IP address or hostname."
          >
            <div class="fl-input fl-input--lg max-w-md">
              <input
                id="own-server-host"
                type="text"
                class="fl-mono"
                placeholder="203.0.113.10"
                formControlName="host"
              />
            </div>
          </fl-field>

          <div class="text-fl-body-sm">
            <button
              type="button"
              class="fl-link"
              [attr.aria-expanded]="needsOpen()"
              aria-controls="own-server-needs"
              data-testid="own-server-needs-toggle"
              (click)="needsOpen.set(!needsOpen())"
            >
              {{ needsOpen() ? 'Hide' : 'What the server needs' }}
            </button>
          </div>
          @if (needsOpen()) {
            <ul
              id="own-server-needs"
              class="m-0 flex flex-col gap-1.5 pl-5 text-fl-body-sm text-fl-ink-muted"
              data-testid="own-server-needs"
            >
              <li>Ubuntu 22.04 or 24.04, with at least 2 GB of memory.</li>
              <li>No cluster installed on it. Reinstall a server that ran one before.</li>
              <li>
                Reachable on SSH port 22, with the root password or the SSH key your provider gave
                you for it.
              </li>
              <li>
                Once created, Flui guides you through one command to paste in a terminal on your
                computer. Flui is never given the password or the key.
              </li>
            </ul>
          }

          <app-name-servers-choice [folded]="true" (chosen)="nameServers.set($event)" />

          <div class="flex gap-2">
            <a flButton="ghost" routerLink="/cluster/new">Back</a>
            <button
              flButton="primary"
              type="submit"
              data-testid="own-server-create"
              [disabled]="creating() || form.invalid || form.pending || !nameServers()"
            >
              @if (creating()) {
                <fl-spinner label="Creating" />
              }
              Create cluster
            </button>
          </div>
        </form>
      </fl-panel>
    </div>
  `,
})
export class ClusterCreateOwnServerComponent implements OnInit {
  private readonly router = inject(Router);
  private readonly clusterService = inject(ClusterService);
  private readonly nameAvailability = inject(ClusterNameAvailabilityService);
  private readonly ownServer = inject(OwnServerClusterService);

  protected readonly breadcrumb: readonly Crumb[] = [
    { label: 'Clusters', link: '/cluster' },
    { label: 'Create cluster', link: '/cluster/new' },
    { label: 'A server you already own' },
  ];

  protected readonly form = new FormGroup({
    name: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.minLength(3)],
      asyncValidators: [
        clusterNameValidator(
          () => this.clusterService.clusters(),
          () => OWN_SERVER_PROVIDER,
          (name, provider) => this.nameAvailability.check(name, provider),
        ),
      ],
    }),
    host: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(/^\s*\S+\s*$/)],
    }),
  });

  private readonly revision = signal(0);
  protected readonly needsOpen = signal(false);
  protected readonly creating = signal(false);
  protected readonly nameServers = signal<NameServersChoice | null>(DEFAULT_NAME_SERVERS);
  protected readonly createError = signal<string | null>(null);

  protected readonly nameError = computed(() => {
    this.revision();
    return clusterNameError(this.form.controls.name);
  });

  protected readonly nameHint = computed(() => {
    this.revision();
    return clusterNameHint(this.form.controls.name);
  });

  protected readonly hostError = computed<string | null>(() => {
    this.revision();
    const control = this.form.controls.host;
    if (!control.errors || !control.touched) return null;
    if (control.errors['required']) return 'Enter the address of the server.';
    return 'Enter one address, without spaces.';
  });

  constructor() {
    this.form.events.pipe(takeUntilDestroyed()).subscribe(() => this.revision.update((v) => v + 1));
  }

  ngOnInit(): void {
    void this.clusterService.loadClusters();
  }

  async create(): Promise<void> {
    this.form.markAllAsTouched();
    const nameServers = this.nameServers();
    if (this.form.invalid || this.form.pending || this.creating() || !nameServers) return;
    this.creating.set(true);
    this.createError.set(null);
    try {
      const { name, host } = this.form.getRawValue();
      const { operationId } = await this.ownServer.create(name, host, nameServers);
      await this.router.navigate(['/cluster/create', operationId]);
    } catch (error) {
      this.createError.set(
        createClusterErrorMessage(error as Parameters<typeof createClusterErrorMessage>[0]),
      );
    } finally {
      this.creating.set(false);
    }
  }
}
