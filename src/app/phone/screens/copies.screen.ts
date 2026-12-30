import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { AppAutoscaling, AppRuntimeService } from '../../features/service/app-runtime.service';
import { ApplicationSnapshotsService } from '../../features/service/application-snapshots.service';
import { ApplicationService } from '../../features/service/application.service';
import { ConfirmService } from '../../ui/overlays/confirm';
import { FlIcon } from '../../ui/primitives/icon';
import { PhoneBar } from '../ui/bar';
import { PHONE_ICONS } from '../ui/icons';
import { PhoneWaiting } from '../ui/waiting';

const MOST = 20;

@Component({
  selector: 'app-copies-screen',
  imports: [PhoneWaiting, RouterLink, FlIcon, PhoneBar],
  providers: [PHONE_ICONS],
  host: { class: 'fa-screen' },
  template: `
    <app-bar title="Copies" [back]="'/apps/applications/' + id()" />
    <div class="fa-body">
      @if (ready()) {
        <div class="fa-empty" style="gap: 28px">
          <div class="fa-step">
            <button
              type="button"
              class="fa-step__button"
              aria-label="One copy less"
              [disabled]="fixed() || count() <= 0"
              (click)="count.set(count() - 1)"
              data-testid="less"
            >
              <fl-icon name="lucideMinus" [size]="32" />
            </button>
            <span class="fa-step__number" aria-live="polite" data-testid="count">{{
              count()
            }}</span>
            <button
              type="button"
              class="fa-step__button"
              aria-label="One copy more"
              [disabled]="fixed() || count() >= most"
              (click)="count.set(count() + 1)"
              data-testid="more"
            >
              <fl-icon name="lucidePlus" [size]="32" />
            </button>
          </div>
          <p class="fa-muted" style="margin: 0" data-testid="how">
            of {{ name() }}<br />{{ how() }}
          </p>
          @if (scaling()?.enabled) {
            <button
              type="button"
              class="fa-chip"
              [disabled]="busy()"
              (click)="byHand()"
              data-testid="by-hand"
            >
              Set it by hand
            </button>
          } @else if (!fixed() && scaling()) {
            <a class="fa-chip" [routerLink]="'/apps/applications/' + id() + '/resources'"
              >Make it automatic</a
            >
          }
          @if (problem(); as said) {
            <p class="fa-note" role="alert">{{ said }}</p>
          }
        </div>
      } @else if (problem(); as said) {
        <div class="fa-empty">
          <h2 class="fa-empty__title">{{ said }}</h2>
          <button type="button" class="fa-btn" (click)="load()">Try again</button>
        </div>
      } @else {
        <div class="fa-empty">
          <app-waiting like="dial" />
        </div>
      }
    </div>
    @if (ready() && !fixed()) {
      <div class="fa-foot">
        <button
          type="button"
          class="fa-btn fa-btn--grow"
          [disabled]="busy() || count() === before()"
          (click)="apply()"
          data-testid="apply"
        >
          {{ busy() ? 'Applying' : 'Apply' }}
        </button>
      </div>
    }
  `,
})
export class CopiesScreen {
  private readonly runtime = inject(AppRuntimeService);
  private readonly applications = inject(ApplicationService);
  private readonly snapshots = inject(ApplicationSnapshotsService);
  private readonly confirmer = inject(ConfirmService);
  private readonly router = inject(Router);

  protected readonly id = toSignal(
    inject(ActivatedRoute).paramMap.pipe(map((p) => p.get('id') ?? '')),
    { requireSync: true },
  );
  protected readonly most = MOST;
  protected readonly scaling = signal<AppAutoscaling | null>(null);
  protected readonly problem = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly count = signal(1);
  protected readonly before = signal(1);

  private readonly now = computed(() => {
    const now = this.runtime.runtime();
    return now?.appId === this.id() ? now : null;
  });
  protected readonly ready = computed(() => !!this.now());
  protected readonly name = computed(() => {
    const app = this.applications.selectedApplication();
    return app?.id === this.id() ? app.name : 'this app';
  });
  /** Why the number is not for a person to set here, when it is not. */
  protected readonly fixed = computed(
    () =>
      this.now()?.replicasRefusal ??
      this.now()?.fixedCountRefusal ??
      (this.before() === 0 ? this.snapshots.startRefused(this.id()) : null),
  );
  protected readonly how = computed(() => {
    const scaling = this.scaling();
    if (scaling?.enabled) return `Automatic, from ${scaling.min} to ${scaling.max}`;
    const fixed = this.fixed();
    if (fixed) return fixed;
    return this.count() === 0 ? 'Zero stops it. It is not deleted.' : 'Set by hand';
  });

  constructor() {
    effect(() => {
      const desired = this.now()?.replicas.desired;
      if (typeof desired !== 'number') return;
      untracked(() => {
        this.count.set(desired);
        this.before.set(desired);
      });
    });
    effect(() => {
      this.id();
      untracked(() => {
        this.scaling.set(null);
        void this.load();
      });
    });
  }

  protected async load(): Promise<void> {
    const id = this.id();
    this.problem.set(null);
    if (this.applications.selectedApplication()?.id !== id) {
      void this.applications.getApplication(id).catch(() => null);
    }
    await Promise.allSettled([
      this.runtime.loadRuntime(id),
      this.runtime.autoscaling(id).then((a) => id === this.id() && this.scaling.set(a)),
    ]);
    if (id === this.id() && !this.ready()) this.problem.set('Flui did not answer');
  }

  protected async byHand(): Promise<void> {
    const sure = await this.confirmer.confirm({
      title: 'Set the copies by hand?',
      body: 'They stop following the load.',
      confirmLabel: 'Set by hand',
    });
    if (!sure) return;
    await this.doing(async () => {
      this.scaling.set(await this.runtime.setAutoscaling(this.id(), { enabled: false }));
      await this.runtime.loadRuntime(this.id());
    });
  }

  protected async apply(): Promise<void> {
    if (
      this.count() === 0 &&
      !(await this.confirmer.confirm({
        title: `Stop ${this.name()}?`,
        body: 'With zero copies nobody can use it.',
        confirmLabel: 'Stop it',
        destructive: true,
      }))
    ) {
      return;
    }
    await this.doing(async () => {
      if (!(await this.runtime.updateReplicas(this.id(), { replicas: this.count() }))) return;
      await this.router.navigateByUrl(`/apps/applications/${this.id()}`, { replaceUrl: true });
    });
  }

  private async doing(work: () => Promise<unknown>): Promise<void> {
    this.busy.set(true);
    this.problem.set(null);
    try {
      await work();
    } catch (error) {
      const said = (error as { error?: { message?: string } }).error?.message;
      this.problem.set(said || (error as Error).message || 'Nothing changed. Try again.');
    } finally {
      this.busy.set(false);
    }
  }
}
